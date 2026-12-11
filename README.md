# PDF Studio 🪄

เครื่องมือจัดการ PDF ทำงานบนเบราว์เซอร์ **100% client-side** — ไม่มี backend, ไม่มีอัปโหลดไฟล์, ไฟล์ไม่ покиเครื่องคุณ

🌐 [ใช้งานเลย →](https://wittawat-sop.github.io/pdf-studio/)

## ฟีเจอร์

- **รวม PDF** — รวมหลายไฟล์เป็นไฟล์เดียว (pdf-lib)
- **แยก PDF** — ตัดช่วงหน้า / แยกเป็นไฟล์ (pdf-lib)
- **แปลงรูปแบบ** — รูป → PDF (img2pdf) และ PDF → รูป PNG (pdf.js render)
- **ทำงานเป็นชุด** — batch merge/split หลายไฟล์ในครั้งเดียว (JSZip)
- **แก้ไข/ทำเครื่องหมาย** — ไฮไลต์/วาด/ข้อความ/ลบหน้า + export PDF พร้อมเครื่องหมาย (pdf.js + pdf-lib)
- **เข้ารหัส/ถอดรหัส** — AES-256 (pdf-encrypt/pdf-decrypt)

## เทคโนโลยี

- [pdf.js](https://mozilla.github.io/pdf.js/) — parse/render PDF
- [pdf-lib](https://pdf-lib.js.org/) — สร้าง/แก้ไข PDF + รูป → PDF (embedPng/embedJpg)
- [JSZip](https://github.com/Stuk/jszip) — ZIP สำหรับ batch
- [Vite](https://vite.dev/) — build tool

## พัฒนาในเครื่อง

```bash
npm install
npm run dev      # dev server
npm test         # unit tests (vitest)
npm run build    # build + คัดลอก samples → dist/
npm run preview  # ทดสอบ dist/
```

## License

MIT