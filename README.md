# 🧢 H.CAP — Website Bán Nón Thời Trang Cao Cấp

[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D18.0.0-green.svg)](https://nodejs.org/)
[![Express.js](https://img.shields.io/badge/Express.js-4.21%2B-black.svg)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%208.9%2B-brightgreen.svg)](https://www.mongodb.com/)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

> **H.CAP** là website thương mại điện tử chuyên bán nón thời trang cao cấp & độc bản.  
> Xây dựng trên **Node.js (Express.js)**, cơ sở dữ liệu **MongoDB (Mongoose)**, kiến trúc **MVC**, tích hợp **PayOS VietQR**, **AI Fashion Stylist 4.0**, **Vòng Quay Trúng Thưởng (Gamification)** và **Tâm Lý Học Mua Hàng FOMO / Social Proof**.

---

## 📁 Cấu Trúc Thư Mục

```
DuAnH-CAP/
├── admin/                          # Phân hệ Quản trị viên (Admin Portal)
│   ├── controllers/                # Bộ điều khiển nghiệp vụ Admin
│   │   ├── danhMucController.js    # Quản lý danh mục & bộ sưu tập
│   │   ├── donHangController.js    # Quản lý đơn hàng & in hóa đơn
│   │   ├── gopYController.js       # Quản lý góp ý & duyệt bình luận
│   │   ├── khoHangController.js    # Quản lý tồn kho & lịch sử nhập xuất
│   │   ├── khuyenMaiController.js  # Quản lý mã giảm giá (Coupons)
│   │   ├── marketingController.js  # Biểu đồ doanh thu & xu hướng Marketing
│   │   ├── nguoiDungController.js  # Quản lý tài khoản & phân quyền
│   │   ├── sanPhamController.js    # Quản lý sản phẩm & thư viện ảnh
│   │   ├── tongQuanController.js   # Bảng điều khiển tổng quan (Dashboard)
│   │   ├── vanChuyenController.js  # Điều phối logistics & nhật ký vận đơn
│   │   └── index.js                # Export tập trung controllers Admin
│   ├── routes/                     # Hệ thống định tuyến Admin
│   │   ├── adminRoutes.js          # Master router bảo vệ & tổng hợp sub-routes
│   │   ├── danhMucRoutes.js
│   │   ├── donHangRoutes.js
│   │   ├── gopYRoutes.js
│   │   ├── khoHangRoutes.js
│   │   ├── khuyenMaiRoutes.js
│   │   ├── marketingRoutes.js
│   │   ├── nguoiDungRoutes.js
│   │   ├── sanPhamRoutes.js
│   │   ├── tongQuanRoutes.js
│   │   ├── vanChuyenRoutes.js
│   │   └── xacThucRoutes.js
│   └── views/                      # Giao diện quản trị (EJS Templates)
│       ├── partials/               # Header, sidebar, footer Admin
│       ├── dashboard.ejs
│       ├── products.ejs
│       ├── orders.ejs
│       ├── order_detail.ejs
│       ├── users.ejs
│       ├── inventory.ejs
│       ├── marketing.ejs
│       └── ...
│
├── config/                         # Cấu hình hệ thống
│   ├── db.js                       # Kết nối MongoDB qua Mongoose
│   └── payos.js                    # Cấu hình cổng thanh toán PayOS
│
├── content/                        # Tài nguyên tĩnh (ảnh sản phẩm, banner, logo)
│
├── controllers/                    # Bộ điều khiển phía Khách hàng (Storefront)
│   ├── authController.js           # Đăng ký, đăng nhập, OTP, đổi mật khẩu
│   ├── cartController.js           # Giỏ hàng session & mini cart
│   ├── customerController.js       # Quản lý tài khoản & địa chỉ giao hàng
│   ├── feedbackController.js       # Gửi góp ý & đánh giá sản phẩm
│   ├── homeController.js           # Trang chủ & trang giới thiệu
│   ├── orderController.js          # Đặt hàng, PayOS, lịch sử đơn hàng
│   └── productController.js        # Danh sách, chi tiết SP & AI Stylist
│
├── middlewares/                    # Phần mềm trung gian (Middlewares)
│   ├── authMiddleware.js           # Xác thực phiên (requireAuth, requireAdmin)
│   ├── i18n.js                     # Đa ngôn ngữ Tiếng Việt / English
│   └── upload.js                   # Xử lý upload ảnh (Multer)
│
├── models/                         # Schemas cơ sở dữ liệu Mongoose (Thuần Việt)
│   ├── gioHang.js                  # Schema giỏ hàng
│   ├── danhMuc.js                  # Schema danh mục sản phẩm
│   ├── binhLuan.js                 # Schema bình luận & đánh giá sao
│   ├── khuyenMai.js                # Schema mã giảm giá / coupon
│   ├── khachHang.js                # Model khách hàng (alias User)
│   ├── gopY.js                     # Schema góp ý & liên hệ phản hồi
│   ├── donHang.js                  # Schema đơn hàng & vận chuyển
│   ├── sanPham.js                  # Schema sản phẩm & biến thể màu sắc
│   ├── khoHang.js                  # Schema lịch sử nhập xuất kho
│   └── nguoiDung.js                # Schema người dùng & phân quyền
│
├── routes/                         # Định tuyến ứng dụng
│   ├── admin.js                    # Cầu nối định tuyến phân hệ Admin
│   ├── api.js                      # REST API (AI Stylist, tìm kiếm, dịch)
│   ├── auth.js                     # Đăng nhập, đăng ký, quên mật khẩu
│   ├── customer.js                 # Tài khoản khách hàng & địa chỉ
│   └── web.js                      # Giao diện Storefront (trang chủ, sản phẩm, giỏ hàng)
│
├── utils/                          # Tiện ích hệ thống
│   └── sendEmail.js                # Gửi email xác nhận đơn hàng & OTP (Nodemailer)
│
├── views/                          # Giao diện khách hàng Storefront (EJS)
│   ├── partials/                   # Header, footer, mini cart, dock tiện ích
│   ├── trangChu.ejs                # Trang chủ Hero Banner Glassmorphism & Voucher Marquee
│   ├── danhSachSanPham.ejs         # Danh sách sản phẩm & bộ lọc phân loại
│   ├── chiTietSanPham.ejs          # Chi tiết sản phẩm, FOMO Live Viewers & bình luận
│   ├── gioHang.ejs                 # Giỏ hàng đầy đủ & cập nhật số lượng
│   ├── thanhToan.ejs               # Thanh toán (COD / PayOS VietQR tự động)
│   ├── datHangThanhCong.ejs        # Thông báo đặt hàng thành công & mã đơn
│   ├── donHangCuaToi.ejs           # Lịch sử đơn hàng & tracking vận chuyển
│   ├── dangNhap.ejs                # Đăng nhập hệ thống
│   ├── dangKy.ejs                  # Đăng ký tài khoản mới
│   ├── quenMatKhau.ejs             # Quên mật khẩu & gửi OTP
│   ├── datLaiMatKhau.ejs           # Đặt lại mật khẩu mới
│   ├── gopY.ejs                    # Gửi góp ý & phản hồi chất lượng
│   ├── gioiThieu.ejs               # Giới thiệu thương hiệu & Flagship Studio
│   └── chinhSach.ejs               # Chính sách mua hàng, đổi trả & bảo hành
│
├── .env.example                    # Mẫu cấu hình biến môi trường
├── .gitignore
├── package.json                    # Thông tin dự án & thư viện npm
├── server.js                       # Entry point — khởi chạy Express server
└── README.md
```

---

## 🛠️ Công Nghệ Sử Dụng

| Thành phần | Công nghệ |
|---|---|
| Runtime | Node.js ≥ 18 (ES Modules) |
| Web Framework | Express.js 4.21+ |
| Cơ sở dữ liệu | MongoDB + Mongoose 8.9+ |
| Template Engine | EJS |
| Session | express-session + connect-mongo |
| Upload ảnh | Multer |
| Bảo mật mật khẩu | bcryptjs |
| Thanh toán | PayOS VietQR (@payos/node) |
| Gửi Email | Nodemailer (Gmail SMTP) |
| QR Code | qrcode |
| Dev Server | Nodemon |

---

## 🚀 Tính Năng Nổi Bật

### 👤 Phân hệ Khách hàng (Storefront)

- **🎡 Vòng Quay Trúng Thưởng (Gamification Loyalty)**:
  - Mini-game vòng quay may mắn tương tác 3D trực quan, hiệu ứng quay kim và âm thanh chuyển động sống động.
  - Phần thưởng phong phú: Tặng voucher giảm giá tiền mặt (10K, 20K, 50K, 100K...), mã giảm giá theo %, freeship áp dụng trực tiếp khi đặt hàng.
  - Thuật toán trúng thưởng thông minh, giới hạn số lượt quay mỗi ngày theo từng tài khoản (tối ưu tỷ lệ giữ chân khách hàng - Retention Rate, chống spam).
- **🔥 Thông Số Ảo Người Mua & Social Proof (Tâm Lý Học Mua Hàng FOMO)**:
  - **Bộ đếm Live Active Viewers**: Hiển thị số lượng khách đang cùng xem sản phẩm theo thời gian thực (biến động ngẫu nhiên từ 15 – 45+ người), tạo cảm giác sản phẩm hot và khan hiếm.
  - **Thông báo mua hàng ảo (Recent Purchase Popups)**: Pop-up góc màn hình hiển thị đơn hàng vừa được khách đặt mua thành công (*"Khách hàng [Tên] vừa đặt mua [Sản phẩm] tại [Khu vực] cách đây vài phút"*), kích hoạt hiệu ứng tâm lý đám đông.
  - **Tối ưu tỷ lệ chuyển đổi (CRO)**: Thúc đẩy khách hàng đưa ra quyết định mua sắm nhanh chóng, giảm tỷ lệ do dự và thoát trang.
- **🤖 Trợ Lý Thời Trang Thông Minh AI Fashion Stylist 4.0**:
  - Gợi ý nón phù hợp theo dáng mặt (mặt tròn, dài, vuông, trái xoan), phong cách (Streetwear, Minimalist, Vintage) và ngân sách.
  - Bộ thẻ gợi ý nhanh (Quick Prompts 1-click) và hiển thị chỉ số % Match gu thời trang trực quan.
- **🎫 Dải Voucher Marquee Chuyển Động Vô Tận (Infinite Coupon Ticker)**:
  - Dải thẻ voucher khuyến mãi chạy ngang mượt mà trên trang chủ (tự động dừng khi rê chuột).
  - Tích hợp tính năng 1-click sao chép mã giảm giá tiện lợi và hiển thị thông báo Toast xác nhận tức thì.
- **💳 Thanh Toán Đa Dạng & Linh Hoạt**:
  - Hỗ trợ thanh toán tiền mặt khi nhận hàng (COD) và thanh toán tự động trực tuyến qua cổng **PayOS VietQR**.
- **📦 Theo Dõi Vận Đơn Chi Tiết (Order Tracking Timeline)**:
  - Tra cứu và theo dõi hành trình giao hàng trực quan từng bước: Chờ xác nhận ➔ Đang đóng gói ➔ Đang vận chuyển ➔ Giao thành công.
- **🛒 Giỏ Hàng Session & Mini Cart Drawer**:
  - Giỏ hàng trượt tiện lợi, cập nhật số lượng, tạm tính và thành tiền tự động mà không cần tải lại trang.
- **🌐 Đa Ngôn Ngữ Song Ngữ (Tiếng Việt ↔ English)**:
  - Chuyển đổi mượt mà giữa Tiếng Việt và English cho toàn bộ giao diện storefront.
- **🔐 Quản Lý Tài Khoản & Quên Mật Khẩu Qua Email OTP**:
  - Đăng ký/đăng nhập an toàn mã hóa mật khẩu bcryptjs, gửi mã OTP 6 số qua Gmail SMTP để khôi phục mật khẩu.

### 🛡️ Phân hệ Quản trị viên (Admin Portal)

- **📊 Dashboard AI & Báo Cáo Doanh Thu**: Biểu đồ thống kê doanh số, lợi nhuận, đơn hàng mới, sản phẩm bán chạy theo từng mốc thời gian.
- **🛡️ Phân Quyền Đa Cấp (Role-Based Access Control)**: Admin (toàn quyền) / Staff (nhân viên tác nghiệp) / Customer (ngăn chặn truy cập phân hệ quản trị).
- **🧢 Quản Lý Sản Phẩm Đa Biến Thể**: Thêm/sửa/xóa sản phẩm, quản lý biến thể màu sắc, kích thước và upload thư viện nhiều ảnh bằng Multer.
- **📦 Quản Lý Kho Hàng & Nhật Ký Nhập Xuất**: Theo dõi tồn kho thực tế, lập phiếu nhập hàng, quản lý lịch sử biến động thẻ kho minh bạch.
- **🚚 Điều Phối Logistics & Vận Chuyển**: Cập nhật trạng thái đơn hàng, gán mã vận đơn và ghi log hành trình giao nhận.
- **🎟️ Quản Lý Phiếu Giảm Giá (Coupons)**: Thiết lập mã khuyến mãi theo số tiền hoặc %, điều kiện đơn hàng tối thiểu và thời hạn áp dụng.
- **💬 Kiểm Duyệt Bình Luận & Tiếp Nhận Góp Ý**: Duyệt/xóa đánh giá sao của sản phẩm và tiếp nhận phản hồi từ khách hàng.

---

## 💻 Hướng Dẫn Cài Đặt & Khởi Chạy

### 1. Yêu cầu môi trường

- [Node.js](https://nodejs.org/) phiên bản **18.x trở lên**
- [MongoDB](https://www.mongodb.com/) đang chạy (Local hoặc Atlas Cloud)

### 2. Cài đặt dependencies

```bash
npm install
```

### 3. Cấu hình biến môi trường

Tạo file `.env` từ file mẫu:

```bash
copy .env.example .env
```

Chỉnh sửa file `.env`:

```env
PORT=3000
BASE_URL=http://localhost:3000
MONGO_URI=mongodb://127.0.0.1:27017/chauanh
SESSION_SECRET=hcap_luxury_secret_session_2026

# PayOS (tùy chọn — bỏ qua nếu chỉ dùng COD)
PAYOS_CLIENT_ID=your_payos_client_id
PAYOS_API_KEY=your_payos_api_key
PAYOS_CHECKSUM_KEY=your_payos_checksum_key

# Gmail SMTP (tùy chọn — bỏ qua nếu không gửi email)
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_gmail_app_password
```

### 4. Khởi chạy ứng dụng

```bash
# Chế độ phát triển (tự động reload khi sửa code)
npm run dev

# Chế độ production
npm start
```

Truy cập sau khi khởi chạy:

| Địa chỉ | Mô tả |
|---|---|
| http://localhost:3000 | 🛍️ Cửa hàng (Storefront) |
| http://localhost:3000/admin | 🔐 Trang Quản Trị (Admin Portal) |

---

### 🔑 5. Tài Khoản Đăng Nhập Quản Trị Viên (Admin)

| Thông tin | Giá trị |
|---|---|
| **Đường dẫn đăng nhập** | `http://localhost:3000/admin/login` (hoặc `http://localhost:3000/admin`) |
| **Tên đăng nhập (Username/Email)** | `admin` *(hoặc `admin@hcap.vn`)* |
| **Mật khẩu (Password)** | `admin123` |
| **Vai trò (Role)** | `admin` (Toàn quyền quản trị) |

> 💡 **Lưu ý bảo mật:** Hệ thống luôn yêu cầu đăng nhập mỗi khi khởi động lại server. Nếu đăng nhập tài khoản Khách hàng thông thường, hệ thống sẽ từ chối truy cập phân hệ Quản trị.

---

## 🗄️ Collections MongoDB

| Collection | Model | Chức năng |
|---|---|---|
| `users` | `nguoiDung.js` | Tài khoản, mật khẩu bcrypt, phân quyền (admin/staff/customer) |
| `sanpham` | `sanPham.js` | Sản phẩm, biến thể màu, ảnh chính & thư viện ảnh phụ |
| `danhmuc` | `danhMuc.js` | Danh mục & bộ sưu tập |
| `donhang` | `donHang.js` | Đơn hàng, thanh toán, mã vận đơn, nhật ký vận chuyển |
| `lich_su_nhap_kho` | `khoHang.js` | Lịch sử nhập xuất kho |
| `phieu_giam_gia` | `khuyenMai.js` | Mã giảm giá, điều kiện & thời hạn |
| `gopy` | `gopY.js` | Góp ý & khiếu nại của khách hàng |
| `binh_luan` | `binhLuan.js` | Bình luận & đánh giá sao sản phẩm |
| `giohang` | `gioHang.js` | Giỏ hàng người dùng & khách vãng lai |


---

*H.CAP © 2026 — Website Thương Mại Điện Tử Nón Thời Trang Cao Cấp. Phát triển trên Node.js & MongoDB.*