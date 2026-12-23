# Line Defect Map

หน้าเว็บปัญหา Defect สาเหตุ และมาตรการแก้ไข ของสาย GI และ PK-CR เป็นไฟล์ static ทั้งหมด ย้ายไปโฮสต์อื่น (เช่น Cloudflare Pages) ได้โดยไม่ต้อง build

| หน้า | ลิงก์ | ใช้ทำอะไร |
|---|---|---|
| Landing | `/` | เลือก Viewer หรือ Admin |
| Viewer | `/#gi`, `/#pkcr` | ดูอย่างเดียว |
| Admin | `/#admin` | รันไฟล์ใหม่, Preview, Cancel / Approve |

- `viewer.js` แผนที่, Landing และเส้นทางหน้าจอ · `admin.js` หน้า Admin · `tools/parser.js` ตัวอ่าน Excel
- `data.json` ข้อมูลปัจจุบัน ห้ามแก้ด้วยมือ เปลี่ยนเมื่อกด Approve เท่านั้น
- `apps-script/Code.gs` ตัวเชื่อมกับ Google Drive และ GitHub รันในบัญชี Google ของเจ้าของ ขั้นตอนตั้งค่าอยู่ในหน้า Admin หัวข้อ "ยังไม่เคยตั้งค่า"
- ห้ามใส่ GitHub token หรือ Web app URL ของ Apps Script ใน repo นี้ ตอนนี้ยังไม่มีการใส่รหัส ใครมี URL ก็สั่ง Approve ได้
- `tools/update.cjs` ใช้กับการ Approve จากหน้าเดิมบน Claude เท่านั้น
