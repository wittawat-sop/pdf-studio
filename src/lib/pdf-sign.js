// pdf-sign.js — client-side PDF digital signature (PKCS#7 detached,
// adbe.pkcs7.detached) using pdf-lib + node-forge.
//
// Strategy: pdf-lib builds the PDF with a Sig dict whose /Contents is a
// fixed-length zero placeholder and whose /ByteRange numbers are refined
// by a fixed-point iteration until the serialized offsets are stable.
// The PKCS#7 signature is then computed over the exact byte ranges and
// written back with a same-length hex swap, so no offsets ever shift.
import { PDFDocument, PDFHexString, PDFString } from 'pdf-lib';
import forge from 'node-forge';

const SUBFILTER = 'adbe.pkcs7.detached';

// ---- helpers -------------------------------------------------------------

function toBinary(buf) {
  return Buffer.from(buf).toString('binary'); // latin1
}

function pdfDate(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `D:${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}` +
    `${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
}

/** Locate the signature dict + /ByteRange + /Contents in serialized PDF bytes. */
function locateSigFields(bytes) {
  const text = Buffer.from(bytes).toString('latin1');
  const si = text.indexOf(`/SubFilter /${SUBFILTER}`);
  if (si < 0) throw new Error('No signature dictionary found in PDF');
  const dictStart = text.lastIndexOf('<<', si);
  const dictEnd = text.indexOf('>>', si);
  if (dictStart < 0 || dictEnd < 0) throw new Error('Malformed signature dictionary');
  const dict = text.slice(dictStart, dictEnd);

  const br = dict.match(/\/ByteRange\s*\[\s*([^\]]*)\]/);
  if (!br) throw new Error('Sig dict has no /ByteRange');
  const byteRange = br[1].trim().split(/\s+/).map(Number);
  if (byteRange.length !== 4) throw new Error('Malformed /ByteRange');

  const cm = dict.match(/\/Contents\s*<([0-9a-fA-F]+)>/);
  if (!cm) throw new Error('Sig dict has no hex /Contents');
  const contentsStart = dictStart + cm.index + cm[0].indexOf('<') + 1;
  const contentsEnd = contentsStart + cm[1].length;

  return { byteRange, contentsStart, contentsEnd, contentsHex: cm[1] };
}

/** Bytes covered by a ByteRange: [0, a) + [b, c). */
function rangeData(bytes, [o0, a, b, c]) {
  return Buffer.concat([bytes.subarray(o0, a), bytes.subarray(b, c)]);
}

// ---- key / certificate ----------------------------------------------------

/** Generate a fresh self-signed RSA key pair + certificate (for testing). */
export function generateTestKeyCert({ cn = 'PDF Studio Test Signer', days = 365, bits = 2048 } = {}) {
  const keyPair = forge.pki.rsa.generateKeyPair({ bits, e: 0x10001 });
  const cert = forge.pki.createCertificate();
  cert.publicKey = keyPair.publicKey;
  cert.serialNumber = '01' + forge.random.getBytesSync(8).toString('hex');
  const now = Date.now();
  cert.validity.notBefore = new Date(now - 24 * 3600 * 1000);
  cert.validity.notAfter = new Date(now + days * 24 * 3600 * 1000);
  const attrs = [{ shortName: 'C', value: 'TH' }, { shortName: 'O', value: 'PDF Studio' }, { shortName: 'CN', value: cn }];
  cert.setSubject(attrs);
  cert.setIssuer(attrs); // self-signed
  cert.sign(keyPair.privateKey, forge.md.sha256.create());
  return {
    privateKeyPem: forge.pki.privateKeyToPem(keyPair.privateKey),
    certificatePem: forge.pki.certificateToPem(cert),
  };
}

/** Parse key material from PEM pair or PKCS#12 (.p12/.pfx). */
export function parseKeyCert(opts) {
  if (opts.p12) {
    if (!opts.p12Password) throw new Error('p12 requires p12Password');
    const asn1 = forge.asn1.fromDer(toBinary(opts.p12));
    const pfx = forge.pkcs12.pkcs12FromAsn1(asn1, String(opts.p12Password));
    const bags = pfx.safeContents.flatMap((sc) => sc.safeBags);
    const keyBag = bags.find((b) => b.type === forge.pki.oids.pkcs8ShroudedKeyBag || b.key);
    const certBag = bags.find((b) => b.type === forge.pki.oids.certBag && b.cert);
    if (!keyBag || !keyBag.key) throw new Error('No private key found in PKCS#12');
    if (!certBag) throw new Error('No certificate found in PKCS#12');
    return { key: keyBag.key, cert: certBag.cert };
  }
  if (!opts.privateKeyPem || !opts.certificatePem) {
    throw new Error('Provide privateKeyPem+certificatePem or p12+p12Password');
  }
  const key = opts.privateKeyPem.includes('PRIVATE KEY')
    ? forge.pki.privateKeyFromPem(opts.privateKeyPem)
    : forge.pki.rsa.privateKeyFromPem(opts.privateKeyPem);
  const cert = forge.pki.certificateFromPem(opts.certificatePem);
  return { key, cert };
}

// ---- PKCS#7 detached signature -------------------------------------------

/** Create a detached PKCS#7 signature (DER) over `data` with the given key/cert. */
export function createDetachedSignature(data, key, cert, digestAlgorithm = forge.pki.oids.sha256) {
  const msg = forge.pkcs7.createSignedData();
  msg.addCertificate(cert);
  msg.content = forge.util.createBuffer(toBinary(data), 'raw');
  msg.addSigner({ key, certificate: cert, digestAlgorithm });
  msg.sign({ detached: true });
  const der = forge.asn1.toDer(msg.toAsn1()).getBytes();
  return Buffer.from(der, 'binary');
}

/** Verify a detached PKCS#7 DER signature over `data` against an embedded cert. */
export function verifyDetachedSignature(data, der, cert) {
  const top = forge.asn1.fromDer(toBinary(der));
  const sd = top.value[1].value[0]; // ContentInfo [0] → SignedData
  const kids = sd.value;
  // certificates: implicit [0] wrapper; signerInfos: last SET OF after contentInfo
  const certWrap = kids.find((k) => k.tagClass === 128 && k.type === 0);
  const setOfs = kids.filter((k) => k.tagClass === 0 && k.type === 17);
  const signerInfos = setOfs[setOfs.length - 1].value;
  const certs = certWrap ? certWrap.value : [];
  const si = signerInfos[0].value;
  const sigBin = si[si.length - 1].value; // signature OCTET STRING
  // digestAlgorithm inside the signerInfo (AlgorithmIdentifier)
  const algoOid = si[2]?.value?.[0]?.value;
  const mdName = Object.entries(forge.pki.oids)
    .filter(([, v]) => v === algoOid)
    .map(([k]) => k)[0] ?? 'sha256';
  const md = forge.md[mdName]?.create() ?? forge.md.sha256.create();
  md.update(toBinary(data));
  const pub = (cert ?? forge.pki.certificateFromAsn1(certs[0])).publicKey;
  // forge's key.verify() expects the digest as a binary string
  // (x509.js passes md.digest().getBytes()), not the md object.
  try {
    return pub.verify(md.digest().getBytes(), sigBin);
  } catch {
    return false; // malformed signature block (wrong key / corrupted DER)
  }
}

// ---- PDF signing ----------------------------------------------------------

async function buildDraft(inputBytes, opts) {
  const { V, sigLen, derHex } = opts;
  const doc = await PDFDocument.load(inputBytes);
  const page = doc.getPage(opts.pageIndex ?? doc.getPageCount() - 1);
  const ctx = doc.context;

  const placeholderHex = derHex ?? '00'.repeat(sigLen);
  const sigDict = ctx.obj({
    Type: 'Sig',
    Filter: 'Adobe.PPKLite',
    SubFilter: SUBFILTER,
    ByteRange: V,
    Contents: PDFHexString.of(placeholderHex),
    M: PDFString.of(pdfDate(opts.signDate)),
    Name: PDFString.of(opts.name),
  });
  const sigRef = ctx.register(sigDict); // single shared object

  const annotDict = ctx.obj({
    Type: 'Annot',
    Subtype: 'Widget',
    FT: 'Sig',
    Rect: ctx.obj([opts.rect[0], opts.rect[1], opts.rect[2], opts.rect[3]]),
    T: PDFString.of(opts.fieldName),
    F: 4,
    V: sigRef,
  });
  page.node.addAnnot(ctx.register(annotDict));

  const acroForm = doc.catalog.getOrCreateAcroForm();
  acroForm.normalizedEntries().Fields.push(sigRef);

  return doc.save({ useObjectStreams: false });
}

/**
 * Sign a PDF (bytes) with a PKCS#7 detached signature.
 * Returns the signed PDF bytes.
 */
export async function signPdfBytes(inputBytes, opts = {}) {
  const { key, cert } = parseKeyCert(opts);
  const name = opts.name ?? 'PDF Studio';
  const fieldName = opts.fieldName ?? 'Signature1';
  const signDate = opts.signDate ?? new Date();
  const pageIndex = opts.pageIndex ?? 0;
  const rect = opts.rect ?? [50, 50, 250, 120];

  // The PKCS#7 DER length is deterministic for a given key/cert (content is
  // detached, so it does not depend on the signed bytes) — measure it once.
  const sigLen = createDetachedSignature(Buffer.alloc(0), key, cert).length;
  const sigLenHex = sigLen * 2;

  // Fixed-point iteration: refine /ByteRange until the serialized offsets
  // stop changing (digit-width of the numbers can shift later offsets).
  let V = [0, 0, 0, 0];
  let bytes = null;
  for (let i = 0; i < 8; i++) {
    bytes = await buildDraft(inputBytes, { V, sigLen, derHex: null, name, fieldName, rect, pageIndex, signDate });
    const pos = locateSigFields(bytes);
    const newV = [0, pos.contentsStart, pos.contentsEnd, bytes.length];
    if (newV[0] === V[0] && newV[1] === V[1] && newV[2] === V[2] && newV[3] === V[3]) break;
    V = newV;
  }
  const pos = locateSigFields(bytes);
  if (pos.contentsHex.length !== sigLenHex) {
    throw new Error('Contents placeholder length mismatch');
  }

  // Sign the exact byte ranges of the final layout.
  const data = rangeData(bytes, V);
  const der = createDetachedSignature(data, key, cert);
  if (der.length !== sigLen) throw new Error('Signature length changed between drafts');

  // In-place same-length hex swap of /Contents. The contents region lies
  // between the two ByteRange segments, so replacing it shifts nothing and
  // keeps the signed byte ranges exactly as computed above.
  const derHex = der.toString('hex').toUpperCase();
  if (derHex.length !== pos.contentsHex.length) {
    throw new Error('Signature hex length mismatch');
  }
  const out = Buffer.from(bytes);
  out.write(derHex, pos.contentsStart, pos.contentsEnd, 'latin1');
  return out;
}

/**
 * Verify the signature in a signed PDF: recompute PKCS#7 over the byte
 * ranges and validate against the certificate embedded in the signature.
 * Returns { valid, subject, byteRange, signedBytes }.
 */
export function verifySignedPdfBytes(bytes) {
  const pos = locateSigFields(bytes);
  const data = rangeData(bytes, pos.byteRange);
  const der = Buffer.from(pos.contentsHex, 'hex');

  const top = forge.asn1.fromDer(toBinary(der));
  const sd = top.value[1].value[0]; // ContentInfo [0] → SignedData
  const certWrap = sd.value.find((k) => k.tagClass === 128 && k.type === 0);
  const cert = forge.pki.certificateFromAsn1(certWrap.value[0]);
  const valid = verifyDetachedSignature(data, der, cert);

  return {
    valid,
    subject: cert.subject.attributes.map((a) => `${a.shortName || a.name}=${a.value}`).join(', '),
    byteRange: pos.byteRange,
    signedBytes: data.length,
  };
}