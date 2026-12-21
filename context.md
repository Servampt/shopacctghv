# Context & Kế Hoạch Xây Dựng Website Bán Acc "Thế Giới Hoa Viên" — `shopacctghv`

> Tài liệu này đóng vai trò là **bản kế hoạch tổng thể** và **file ngữ cảnh trung tâm (`context.md`)** để thống nhất mục tiêu, kiến trúc, dữ liệu, giao diện và lộ trình triển khai cho website **`shopacctghv`** — nền tảng mua bán, thu mua và ký gửi tự động tài khoản game **Thế Giới Hoa Viên (Của Tôi)**.

---

## 0. Quyết Định Đã Chốt

- **Tên thương hiệu / Website:** `shopacctghv`
- **Mô hình vận hành:** Bán & bàn giao tài khoản **tự động** trên web (Ví người dùng + VietQR động + Webhook xác nhận thanh toán).
- **Tính năng Thu mua / Ký gửi acc:** **Có ngay từ giai đoạn 1** (cho phép người chơi gửi thông tin acc muốn bán hoặc ký gửi cho shop duyệt).
- **Quản lý mã nguồn & Deploy:** Mã nguồn lưu trên **GitHub**, triển khai **Fullstack trên Vercel** (kết nối tự động với GitHub repo) và kết nối **Database qua biến môi trường (`DATABASE_URL`)** — không dùng GitHub Pages vì GitHub Pages không chạy được backend/DB/webhook.

---

## 1. Tổng Quan Dự Án

- **Mục tiêu:** Xây dựng một nền tảng web chuyên nghiệp, dễ dùng, giao diện mang phong cách khu vườn ấm áp/mộng mơ để trưng bày, tìm kiếm, thanh toán và bàn giao tự động tài khoản game **Thế Giới Hoa Viên**.
- **Đối tượng người dùng:**
  - **Khách mua acc:** Người chơi muốn mua acc có sẵn cấp độ, VIP, trang phục hoa giới hạn, hạt giống hiếm, đồ trang trí vườn hoặc kim nguyên bảo.
  - **Admin / Chủ shop:** Đăng acc, quản lý kho acc, giá bán, mã giảm giá, duyệt đơn/khiếu nại, quản lý người dùng và doanh thu.
  - *(Tùy chọn mở rộng giai đoạn 2)* **Cộng tác viên / Người bán ký gửi:** Gửi acc lên shop bán hộ, shop ăn hoa hồng trung gian.
- **Đặc thù sản phẩm (Acc Thế Giới Hoa Viên):**
  - Tên/mã acc (VD: `TGHV-00125`)
  - Server / Cụm máy chủ
  - Cấp độ nhân vật / Cấp khu vườn
  - Cấp VIP / Thẻ tháng / Thẻ vĩnh viễn
  - Số lượng bộ trang phục hoa / trang phục giới hạn / đồ trang trí hiếm
  - Số lượng hoa hiếm / cấp độ hoa / ô đất đã mở
  - Tài nguyên còn lại (Kim nguyên bảo, vàng, nguyên liệu, vé quay...)
  - Tình trạng liên kết / bảo mật (VD: Trắng thông tin, liên kết Gmail phụ giao full, Facebook clone giao full...)
  - Ảnh chụp màn hình thực tế (khu vườn, tủ đồ/trang phục, túi đồ, thông tin VIP & liên kết)

---

## 2. Đề Xuất Công Nghệ (Tech Stack)

Chọn bộ công nghệ phổ biến, dễ bảo trì, tối ưu SEO và tốc độ tải ảnh:

| Thành phần | Đề xuất | Lý do |
|---|---|---|
| **Frontend + Fullstack** | **Next.js (App Router) + TypeScript** | Hỗ trợ SSR/SSG tốt cho SEO sản phẩm, dễ tách API routes/Server Actions. |
| **UI / Styling** | **Tailwind CSS + shadcn/ui + Lucide Icons** | Thiết kế nhanh, responsive chuẩn mobile (đa số khách mua acc dùng điện thoại). |
| **Database** | **PostgreSQL** + **Prisma ORM** (hoặc Supabase) | Quản lý giao dịch, số dư ví và trạng thái acc đảm bảo tính toàn vẹn (`transaction`). |
| **Xác thực (Auth)** | **Auth.js (NextAuth)** hoặc **Supabase Auth** | Đăng nhập Email/Google, phân quyền `USER` / `ADMIN`. |
| **Lưu trữ ảnh** | **Cloudinary** hoặc **Cloudflare R2** | Nén ảnh tự động (WebP), tạo thumbnail nhanh cho gallery ảnh acc. |
| **Thanh toán (VN)** | **VietQR động + Webhook (SePay / Casso / PayOS)** | Quét mã QR chuyển khoản ngân hàng tự động cộng tiền ví / xác nhận đơn 24/7. |
| **Deploy & Hosting** | **GitHub (mã nguồn) + Vercel (Fullstack runtime)** | GitHub Pages chỉ chạy web tĩnh; kết nối GitHub → Vercel giúp chạy API, webhook VietQR và tự động deploy mỗi lần `git push`. |

> **Gợi ý MVP nhanh:** Có thể bắt đầu với phiên bản **UI + mock data** trước để duyệt giao diện, sau đó nối database và thanh toán tự động ở giai đoạn tiếp theo.

---

## 3. Phong Cách Thiết Kế & Nhận Diện (UI/UX)

- **Chủ đề:** *Botanical / Cozy Garden* — nhẹ nhàng, tinh tế, nữ tính/mộng mơ nhưng vẫn tạo cảm giác **uy tín, minh bạch như shop thương mại điện tử**.
- **Bảng màu gợi ý:**
  - Nền chính: Kem/trắng ấm (`#FFFBF7` hoặc `#FAF7F2`)
  - Màu chủ đạo (Primary): Hồng hoa đào / Hoa hồng pastel đậm (`#D96B8A` hoặc `#C85A7C`)
  - Màu phụ (Secondary): Xanh lá sage / lá non (`#5F8D6E`)
  - Màu nhấn (Accent/VIP): Vàng champagne (`#D4A24C`)
  - Trạng thái: Còn hàng (xanh ngọc), Đang giữ chỗ (vàng cam), Đã bán (xám).
- **Typography:** Font tiếng Việt đẹp, dễ đọc (VD: `Be Vietnam Pro` cho nội dung, `Quicksand` hoặc `Lora` cho tiêu đề nhẹ nhàng).
- **Ưu tiên Mobile-First:** Nút "Mua ngay", "Liên hệ Zalo/Fanpage", bộ lọc dạng bottom sheet, xem ảnh full-screen (lightbox).

---

## 4. Cấu Trúc Trang & Tính Năng Chi Tiết

### 4.1. Khu vực Khách hàng (Storefront)
1. **Trang chủ (`/`)**
   - Banner giới thiệu shop + cam kết uy tín (Bảo hành, Giao tự động, Hỗ trợ đổi thông tin).
   - Thống kê nhanh (Số acc đã bán, Khách hàng hài lòng, Đang sẵn hàng).
   - Danh mục nổi bật: *Acc Tân Thủ / Starter*, *Acc Trang Phục Hiếm*, *Acc VIP Cao*, *Acc Trắng Thông Tin*, *Acc Thanh Lý Giá Rẻ*.
   - Danh sách acc mới về & acc hot.
   - Đánh giá khách hàng / Feedback giao dịch gần đây.
   - Quy trình mua acc 3 bước & FAQ ngắn.
2. **Danh sách & Bộ lọc Acc (`/tai-khoan`)**
   - Tìm kiếm theo mã acc, từ khóa (tên trang phục, hoa, server).
   - Bộ lọc nâng cao: Khoảng giá, Server, Cấp độ vườn, Cấp VIP, Tình trạng liên kết (trắng thông tin / full mail), Danh mục.
   - Sắp xếp: Mới nhất, Giá thấp → cao, Giá cao → thấp, Nổi bật.
   - Phân trang hoặc tải thêm.
3. **Chi tiết Acc (`/tai-khoan/[slug]`)**
   - Gallery ảnh chất lượng cao có phóng to (lightbox).
   - Bảng thông số acc rõ ràng (Mã, Server, Cấp, VIP, Trang phục, Tài nguyên, Liên kết).
   - Badge tình trạng: `Còn hàng`, `Đang giữ`, `Đã bán`.
   - Giá bán, giá gốc (nếu giảm), nút **Mua ngay**, **Thêm yêu thích**, **Chat hỗ trợ**.
   - Lưu ý bảo mật & chính sách bảo hành riêng của shop.
   - Gợi ý acc tương tự cùng tầm giá.
4. **Nạp tiền / Thanh toán (`/nap-tien`, `/thanh-toan`)**
   - Nạp số dư vào ví bằng QR ngân hàng (nội dung chuyển khoản tự sinh theo mã user).
   - Thanh toán trực tiếp đơn hàng qua VietQR (giữ acc trong 10–15 phút chờ thanh toán).
   - Hỗ trợ mã giảm giá (voucher).
5. **Tài khoản cá nhân (`/ho-so`)**
   - Số dư ví & lịch sử biến động số dư.
   - **Lịch sử mua acc:** Xem thông tin đăng nhập (tài khoản/mật khẩu/mail đi kèm) sau khi thanh toán thành công (có nút sao chép & ẩn/hiện mật khẩu).
   - Danh sách acc yêu thích.
   - Gửi yêu cầu hỗ trợ / bảo hành theo mã đơn.
6. **Thu mua & Ký gửi Acc (`/thu-mua-ky-gui`)** *(có ngay từ Giai đoạn 1)*
   - Form gửi thông tin acc muốn bán thẳng cho shop (**Thu mua**) hoặc nhờ shop bán hộ (**Ký gửi**).
   - Các trường: Server, cấp độ, VIP, trang phục hoa nổi bật, tình trạng liên kết, giá mong muốn, upload ảnh chụp màn hình, SĐT/Zalo liên hệ.
   - Theo dõi trạng thái phiếu: `Chờ duyệt` → `Đang định giá / Thương lượng` → `Đã duyệt đăng bán` / `Đã thu mua` / `Từ chối`.
   - Đối với ký gửi: lưu tỷ lệ hoa hồng thỏa thuận và trạng thái thanh toán tiền cho người gửi sau khi acc bán thành công.
7. **Trang thông tin & Hỗ trợ**
   - Hướng dẫn mua hàng & đổi thông tin bảo mật (`/huong-dan`)
   - Chính sách bảo hành, hoàn tiền & quy định ký gửi (`/chinh-sach`)
   - Blog / Mẹo chơi / Bảng giá giftcode & định giá acc (tùy chọn SEO).

### 4.2. Khu vực Quản trị (Admin Panel - `/admin`)
1. **Dashboard:** Doanh thu ngày/tháng, số acc tồn kho, số đơn đã bán, nạp tiền hôm nay, biểu đồ doanh thu.
2. **Quản lý Acc (`/admin/accounts`):**
   - Thêm/sửa/ẩn/xóa acc, upload nhiều ảnh, kéo thả sắp xếp ảnh bìa.
   - Gắn trạng thái (`AVAILABLE`, `RESERVED`, `SOLD`, `HIDDEN`).
   - Lưu thông tin bàn giao nhạy cảm (mã hóa trước khi lưu DB).
3. **Quản lý Đơn hàng (`/admin/orders`):**
   - Xem chi tiết đơn, xử lý đơn thủ công nếu webhook lỗi, đánh dấu hoàn tất/hoàn tiền.
4. **Quản lý Người dùng & Ví (`/admin/users`):**
   - Cộng/trừ số dư thủ công (có ghi log lý do), khóa tài khoản vi phạm.
5. **Quản lý Thu mua / Ký gửi (`/admin/consignments`):** Duyệt phiếu khách gửi, ghi chú định giá, chuyển nhanh 1 click từ phiếu ký gửi đã duyệt sang bài đăng acc chính thức.
6. **Quản lý Mã giảm giá, Danh mục, Feedback & Banner.**

---

## 5. Mô Hình Dữ Liệu Cơ Bản (Database Schema Concept)

- `User`: `id`, `email`, `name`, `phone`, `role (USER|ADMIN)`, `balance`, `createdAt`
- `Category`: `id`, `name`, `slug`, `description`, `sortOrder`
- `Account`:
  - `id`, `code` (unique, VD: `TGHV-001`), `slug`, `title`, `description`
  - `price`, `originalPrice`, `status (AVAILABLE|RESERVED|SOLD|HIDDEN)`
  - `server`, `level`, `vipLevel`, `outfitCount`, `rareFlowers`, `bindType`
  - `credentialsEncrypted` (JSON mã hóa: `username`, `password`, `email`, `emailPassword`, `note`)
  - `categoryId`, `views`, `featured`, `reservedUntil`, `createdAt`
- `AccountImage`: `id`, `accountId`, `url`, `isCover`, `sortOrder`
- `Order`: `id`, `orderCode`, `userId`, `accountId`, `amount`, `discountAmount`, `finalAmount`, `paymentMethod (WALLET|VIETQR)`, `status (PENDING|PAID|CANCELLED|REFUNDED)`, `paidAt`, `createdAt`
- `WalletTransaction`: `id`, `userId`, `type (DEPOSIT|PURCHASE|REFUND|ADMIN_ADJUST)`, `amount`, `balanceBefore`, `balanceAfter`, `referenceCode`, `note`, `createdAt`
- `Coupon`: `id`, `code`, `discountType (PERCENT|FIXED)`, `value`, `maxUses`, `usedCount`, `expiresAt`, `active`
- `SupportTicket`: `id`, `userId`, `orderId`, `subject`, `message`, `status`, `createdAt`
- `ConsignmentRequest`: `id`, `userId (optional)`, `type (SELL_TO_SHOP|CONSIGN)`, `server`, `level`, `vipLevel`, `bindType`, `expectedPrice`, `commissionRate`, `contactZalo`, `description`, `imagesJson`, `status (PENDING|REVIEWING|APPROVED|PURCHASED|REJECTED)`, `adminNote`, `createdAt`
- `Feedback`: `id`, `customerName`, `rating`, `content`, `imageUrl`, `isVerified`, `createdAt`

---

## 6. Bảo Mật & An Toàn Giao Dịch (Rất Quan Trọng)

1. **Mã hóa thông tin acc:** Mật khẩu game / email bàn giao phải được **mã hóa ở backend** (AES-256-GCM với key lưu trong biến môi trường), chỉ giải mã và trả về cho đúng `userId` đã thanh toán thành công đơn đó.
2. **Chống bán trùng (Race Condition):** Khi mua acc, luôn bọc trong **database transaction** + kiểm tra điều kiện `status = 'AVAILABLE'` (cập nhật nguyên tử `UPDATE ... WHERE id = ? AND status = 'AVAILABLE'`).
3. **Giữ chỗ có thời hạn:** Khi khách chọn thanh toán VietQR, chuyển `status = 'RESERVED'` trong 10–15 phút. Quá hạn tự động trả lại `AVAILABLE`.
4. **Xác thực Webhook thanh toán:** Kiểm tra chữ ký / API key từ cổng VietQR, đảm bảo **idempotency** (một mã giao dịch ngân hàng không bao giờ cộng tiền 2 lần).
5. **Chống spam & truy cập trái phép:** Rate limit API đăng nhập/mua hàng, phân quyền chặt chẽ ở server cho mọi route `/admin/*`.
6. **Lưu ý pháp lý & minh bạch:** Ghi rõ chính sách bảo hành, trách nhiệm đổi thông tin sau khi nhận acc, tránh tranh chấp.

---

## 7. Lộ Trình Triển Khai (Roadmap)

### Giai đoạn 1: MVP Giao diện & Trải nghiệm (Tuần 1)
- [ ] Khởi tạo dự án Next.js + TypeScript + Tailwind CSS.
- [ ] Thiết kế Design System (màu sắc, font, component thẻ acc, nút, badge, navbar, footer).
- [ ] Xây dựng các trang chính với mock data: Trang chủ, Danh sách + Bộ lọc, Chi tiết acc (lightbox), Hướng dẫn/Chính sách.
- [ ] Tối ưu hiển thị mobile & desktop.

### Giai đoạn 2: Backend, Database & Admin (Tuần 2)
- [ ] Kết nối PostgreSQL + Prisma và chạy migration.
- [ ] Xây dựng đăng nhập/đăng ký, phân quyền `USER`/`ADMIN`.
- [ ] Làm trang Admin CRUD acc, upload ảnh lên Cloudinary/R2, mã hóa credentials.
- [ ] Kết nối storefront với dữ liệu thật từ DB.

### Giai đoạn 3: Thanh toán Tự động & Bàn giao (Tuần 3)
- [ ] Xây dựng hệ thống ví người dùng & lịch sử giao dịch.
- [ ] Tích hợp VietQR động + Webhook (SePay / Casso / PayOS) để nạp tiền & thanh toán trực tiếp.
- [ ] Hoàn thiện luồng mua acc (transaction chống mua trùng, tự động mở khóa thông tin acc sau khi thanh toán).
- [ ] Thêm mã giảm giá (voucher) và yêu cầu hỗ trợ/bảo hành.

### Giai đoạn 4: Kiểm thử, SEO & Ra mắt (Tuần 4)
- [ ] Kiểm thử edge cases: 2 người bấm mua cùng lúc, webhook gửi lặp, hết hạn giữ chỗ QR.
- [ ] Tối ưu SEO (metadata, Open Graph khi share link acc lên Facebook/Zalo, sitemap).
- [ ] Cài đặt thông báo đơn mới về Telegram/Discord cho admin.
- [ ] Deploy production, cấu hình tên miền và backup database định kỳ.

---

## 8. Cách Kết Nối Database & Triển Khai Từ GitHub Ra Web Thật

> **Lưu ý quan trọng:** **GitHub Pages** chỉ host được website tĩnh (HTML/CSS/JS), **không** chạy được API backend, **không** kết nối DB an toàn và **không** nhận được webhook thanh toán VietQR. Do đó mô hình chuẩn là **GitHub (lưu code) → Vercel (chạy web + API) → Database (PostgreSQL / MySQL / Supabase)**.

### Các bước thực hiện:
1. **Đẩy mã nguồn lên GitHub:**
   - Tạo repo GitHub (nên để **Private**).
   - **Không bao giờ** commit file `.env` (chứa mật khẩu DB, key mã hóa, API key thanh toán) lên GitHub; luôn thêm `.env*` vào `.gitignore`.
2. **Chuẩn bị Database online:**
   - Nếu **đã có DB riêng** (PostgreSQL / MySQL / Supabase / Neon): lấy chuỗi kết nối `DATABASE_URL` (đảm bảo DB mở truy cập từ internet / cho phép SSL).
   - Nếu **chưa có**: tạo miễn phí trên **Supabase** hoặc **Neon** (PostgreSQL) rồi copy `DATABASE_URL`.
3. **Khai báo biến môi trường (`.env.local` khi chạy máy và trên Vercel khi live):**
   ```env
   DATABASE_URL="postgresql://user:password@host:5432/dbname?sslmode=require"
   AUTH_SECRET="chuoi-ngau-nhien-bi-mat"
   CREDENTIALS_ENCRYPTION_KEY="khoa-32-byte-hex-de-ma-hoa-mat-khau-acc"
   VIETQR_BANK_ID="..."
   VIETQR_ACCOUNT_NO="..."
   VIETQR_WEBHOOK_SECRET="..."
   ```
4. **Kết nối GitHub với Vercel để ra web:**
   - Đăng nhập [Vercel](https://vercel.com) bằng GitHub → **Add New Project** → chọn repo `shopacctghv`.
   - Trong phần **Environment Variables**, dán toàn bộ biến ở bước 3.
   - Bấm **Deploy** → Vercel tự build, cấp link `https://shopacctghv.vercel.app` (sau đó gắn tên miền riêng nếu có).
   - Chạy lệnh migration DB một lần: `npx prisma db push` (hoặc `npx prisma migrate deploy`).
   - Về sau mỗi lần `git push` lên GitHub, Vercel sẽ tự cập nhật web mới nhất.

---

## 9. Thông Tin Cần Bổ Sung Để Bắt Đầu Code

1. **Loại Database bạn đang có:** PostgreSQL, MySQL, MongoDB, hay Supabase? (Để cấu hình đúng ORM/adapter ngay từ đầu.)
2. **Cổng nhận biến động số dư VietQR dự kiến:** SePay, PayOS, hay Casso? (Hoặc làm sẵn mock webhook để gắn key sau.)
3. **Mức phí/hoa hồng ký gửi mặc định** (nếu muốn hiển thị sẵn trên form `/thu-mua-ky-gui`).

---

## 10. Chế Độ Giáng Sinh (Cozy Winter Botanical / Boutique Noel)

- Theme Noel được bật mặc định qua `body.theme-christmas`, module `js/features/christmas.js` và stylesheet `css/christmas.css`.
- Khách truy cập hoặc Admin có thể bật/tắt **Chế độ Noel** và **Tuyết rơi** bất kỳ lúc nào ngay ở cụm nút dưới **Footer** (trạng thái lưu trong `localStorage`).
- Sau mùa lễ, nếu muốn mặc định tắt Noel cho mọi khách mới: đổi `loadBool(THEME_KEY, true)` → `loadBool(THEME_KEY, false)` trong `js/features/christmas.js` và gỡ class `theme-christmas` khỏi thẻ `<body>` trong `index.html`.
