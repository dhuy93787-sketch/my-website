/**
 * Dữ liệu 63 Tỉnh/Thành - Quận/Huyện - Xã/Phường Việt Nam
 * Cấu trúc: districts là mảng object {name, wards}
 */
window.VN_LOCATIONS = [
    {
        name: "TP. Hồ Chí Minh",
        districts: [
            {name:"Quận 1",wards:["Phường Bến Nghé","Phường Bến Thành","Phường Cầu Kho","Phường Cầu Ông Lãnh","Phường Cô Giang","Phường Đa Kao","Phường Nguyễn Cư Trinh","Phường Nguyễn Thái Bình","Phường Phạm Ngũ Lão","Phường Tân Định"]},
            {name:"Quận 3",wards:["Phường 1","Phường 2","Phường 3","Phường 4","Phường 5","Phường 9","Phường 11","Phường 12","Phường 14","Phường Võ Thị Sáu"]},
            {name:"Quận 4",wards:["Phường 1","Phường 2","Phường 3","Phường 4","Phường 8","Phường 9","Phường 13","Phường 15","Phường 16","Phường 18"]},
            {name:"Quận 5",wards:["Phường 1","Phường 2","Phường 4","Phường 5","Phường 7","Phường 9","Phường 11","Phường 12","Phường 13","Phường 14"]},
            {name:"Quận 6",wards:["Phường 1","Phường 2","Phường 4","Phường 5","Phường 7","Phường 8","Phường 9","Phường 10","Phường 11","Phường 12","Phường 13","Phường 14"]},
            {name:"Quận 7",wards:["Phường Bình Thuận","Phường Phú Mỹ","Phường Phú Thuận","Phường Tân Hưng","Phường Tân Kiểng","Phường Tân Phong","Phường Tân Quy","Phường Tân Thuận Đông","Phường Tân Thuận Tây"]},
            {name:"Quận 8",wards:["Phường Rạch Ông","Phường 4","Phường 5","Phường 6","Phường 7","Phường Hưng Phú","Phường Xóm Củi","Phường 14","Phường 15","Phường 16"]},
            {name:"Quận 10",wards:["Phường 1","Phường 2","Phường 4","Phường 6","Phường 8","Phường 9","Phường 10","Phường 12","Phường 13","Phường 14","Phường 15"]},
            {name:"Quận 11",wards:["Phường 1","Phường 3","Phường 4","Phường 5","Phường 6","Phường 7","Phường 8","Phường 10","Phường 11","Phường 14","Phường 15","Phường 16"]},
            {name:"Quận 12",wards:["Phường An Phú Đông","Phường Đông Hưng Thuận","Phường Hiệp Thành","Phường Tân Chánh Hiệp","Phường Tân Hưng Thuận","Phường Tân Thới Hiệp","Phường Tân Thới Nhất","Phường Thạnh Lộc","Phường Thạnh Xuân","Phường Thới An","Phường Trung Mỹ Tây"]},
            {name:"Quận Bình Thạnh",wards:["Phường 1","Phường 2","Phường 5","Phường 7","Phường 11","Phường 12","Phường 14","Phường 15","Phường 19","Phường 22","Phường 24","Phường 25","Phường 26","Phường 27","Phường 28"]},
            {name:"Quận Bình Tân",wards:["Phường An Lạc","Phường An Lạc A","Phường Bình Hưng Hòa","Phường Bình Hưng Hòa A","Phường Bình Hưng Hòa B","Phường Bình Trị Đông","Phường Bình Trị Đông A","Phường Bình Trị Đông B","Phường Tân Tạo","Phường Tân Tạo A"]},
            {name:"Quận Gò Vấp",wards:["Phường 1","Phường 3","Phường 5","Phường 6","Phường 8","Phường 10","Phường 11","Phường 12","Phường 13","Phường 15","Phường 16","Phường 17"]},
            {name:"Quận Phú Nhuận",wards:["Phường 1","Phường 2","Phường 4","Phường 5","Phường 7","Phường 8","Phường 9","Phường 10","Phường 11","Phường 15","Phường 17"]},
            {name:"Quận Tân Bình",wards:["Phường 1","Phường 2","Phường 3","Phường 4","Phường 5","Phường 6","Phường 7","Phường 8","Phường 9","Phường 10","Phường 11","Phường 12","Phường 13","Phường 14","Phường 15"]},
            {name:"Quận Tân Phú",wards:["Phường Hiệp Tân","Phường Hòa Thạnh","Phường Phú Thạnh","Phường Phú Thọ Hòa","Phường Phú Trung","Phường Sơn Kỳ","Phường Tân Quý","Phường Tân Sơn Nhì","Phường Tân Thành","Phường Tân Thới Hòa","Phường Tây Thạnh"]},
            {name:"TP. Thủ Đức",wards:["Phường An Khánh","Phường An Lợi Đông","Phường An Phú","Phường Bình Chiểu","Phường Bình Thọ","Phường Bình Trưng Đông","Phường Bình Trưng Tây","Phường Cát Lái","Phường Hiệp Bình Chánh","Phường Hiệp Bình Phước","Phường Hiệp Phú","Phường Linh Chiểu","Phường Linh Đông","Phường Linh Tây","Phường Linh Trung","Phường Linh Xuân","Phường Long Bình","Phường Long Phước","Phường Long Thạnh Mỹ","Phường Long Trường","Phường Phú Hữu","Phường Phước Bình","Phường Phước Long A","Phường Phước Long B","Phường Tam Bình","Phường Tam Phú","Phường Tân Phú","Phường Tăng Nhơn Phú A","Phường Tăng Nhơn Phú B","Phường Thạnh Mỹ Lợi","Phường Thảo Điền","Phường Thủ Thiêm","Phường Trường Thạnh","Phường Trường Thọ"]},
            {name:"Huyện Bình Chánh",wards:["Thị trấn Tân Túc","Xã An Phú Tây","Xã Bình Chánh","Xã Bình Hưng","Xã Bình Lợi","Xã Đa Phước","Xã Hưng Long","Xã Lê Minh Xuân","Xã Phạm Văn Hai","Xã Phong Phú","Xã Quy Đức","Xã Tân Kiên","Xã Tân Nhựt","Xã Tân Quý Tây","Xã Vĩnh Lộc A","Xã Vĩnh Lộc B"]},
            {name:"Huyện Hóc Môn",wards:["Thị trấn Hóc Môn","Xã Bà Điểm","Xã Đông Thạnh","Xã Nhị Bình","Xã Tân Hiệp","Xã Tân Thới Nhì","Xã Tân Xuân","Xã Thới Tam Thôn","Xã Trung Chánh","Xã Xuân Thới Đông","Xã Xuân Thới Sơn","Xã Xuân Thới Thượng"]},
            {name:"Huyện Củ Chi",wards:["Thị trấn Củ Chi","Xã An Nhơn Tây","Xã An Phú","Xã Bình Mỹ","Xã Hòa Phú","Xã Nhuận Đức","Xã Phạm Văn Cội","Xã Phú Hòa Đông","Xã Phú Mỹ Hưng","Xã Phước Hiệp","Xã Phước Thạnh","Xã Phước Vĩnh An","Xã Tân An Hội","Xã Tân Phú Trung","Xã Tân Thạnh Đông","Xã Tân Thạnh Tây","Xã Tân Thông Hội","Xã Thái Mỹ","Xã Trung An","Xã Trung Lập Hạ","Xã Trung Lập Thượng"]},
            {name:"Huyện Nhà Bè",wards:["Thị trấn Nhà Bè","Xã Hiệp Phước","Xã Long Thới","Xã Nhơn Đức","Xã Phú Xuân","Xã Phước Kiển","Xã Phước Lộc"]},
            {name:"Huyện Cần Giờ",wards:["Thị trấn Cần Thạnh","Xã An Thới Đông","Xã Bình Khánh","Xã Long Hòa","Xã Lý Nhơn","Xã Tam Thôn Hiệp","Xã Thạnh An"]}
        ]
    },
    {
        name: "Hà Nội",
        districts: [
            {name:"Quận Ba Đình",wards:["Phường Cống Vị","Phường Điện Biên","Phường Đội Cấn","Phường Giảng Võ","Phường Kim Mã","Phường Liễu Giai","Phường Ngọc Hà","Phường Ngọc Khánh","Phường Phúc Xá","Phường Quán Thánh","Phường Thành Công","Phường Trúc Bạch","Phường Vĩnh Phúc"]},
            {name:"Quận Hoàn Kiếm",wards:["Phường Chương Dương","Phường Cửa Đông","Phường Cửa Nam","Phường Đồng Xuân","Phường Hàng Bạc","Phường Hàng Bồ","Phường Hàng Buồm","Phường Hàng Đào","Phường Hàng Gai","Phường Hàng Mã","Phường Hàng Trống","Phường Lý Thái Tổ","Phường Phan Chu Trinh","Phường Phúc Tân","Phường Tràng Tiền","Phường Trần Hưng Đạo","Phường Hàng Bông","Phường Hàng Bài"]},
            {name:"Quận Tây Hồ",wards:["Phường Bưởi","Phường Nhật Tân","Phường Phú Thượng","Phường Quảng An","Phường Tây Hồ","Phường Thụy Khuê","Phường Xuân La","Phường Yên Phụ"]},
            {name:"Quận Long Biên",wards:["Phường Bồ Đề","Phường Cự Khối","Phường Đức Giang","Phường Gia Thụy","Phường Giang Biên","Phường Long Biên","Phường Ngọc Lâm","Phường Ngọc Thụy","Phường Phúc Đồng","Phường Phúc Lợi","Phường Sài Đồng","Phường Thạch Bàn","Phường Thượng Thanh","Phường Việt Hưng"]},
            {name:"Quận Cầu Giấy",wards:["Phường Dịch Vọng","Phường Dịch Vọng Hậu","Phường Mai Dịch","Phường Nghĩa Đô","Phường Nghĩa Tân","Phường Quan Hoa","Phường Trung Hòa","Phường Yên Hòa"]},
            {name:"Quận Đống Đa",wards:["Phường Cát Linh","Phường Hàng Bột","Phường Hào Nam","Phường Khâm Thiên","Phường Kim Liên","Phường Khương Thượng","Phường Láng Hạ","Phường Láng Thượng","Phường Nam Đồng","Phường Ô Chợ Dừa","Phường Phương Liên - Trung Tự","Phường Phương Mai","Phường Quang Trung","Phường Thịnh Quang","Phường Thổ Quan","Phường Trung Liệt","Phường Văn Miếu - Quốc Tử Giám"]},
            {name:"Quận Hai Bà Trưng",wards:["Phường Bạch Đằng","Phường Bách Khoa","Phường Đồng Nhân","Phường Đồng Tâm","Phường Lê Đại Hành","Phường Minh Khai","Phường Nguyễn Du","Phường Phạm Đình Hổ","Phường Phố Huế","Phường Quỳnh Lôi","Phường Quỳnh Mai","Phường Thanh Lương","Phường Thanh Nhàn","Phường Trương Định","Phường Vĩnh Tuy"]},
            {name:"Quận Hoàng Mai",wards:["Phường Đại Kim","Phường Định Công","Phường Giáp Bát","Phường Hoàng Liệt","Phường Hoàng Văn Thụ","Phường Lĩnh Nam","Phường Mai Động","Phường Tân Mai","Phường Thanh Trì","Phường Thịnh Liệt","Phường Trần Phú","Phường Tương Mai","Phường Vĩnh Hưng","Phường Yên Sở"]},
            {name:"Quận Thanh Xuân",wards:["Phường Hạ Đình","Phường Khương Đình","Phường Khương Mai","Phường Khương Trung","Phường Nhân Chính","Phường Phương Liệt","Phường Thanh Xuân Bắc","Phường Thanh Xuân Trung","Phường Thượng Đình"]},
            {name:"Quận Nam Từ Liêm",wards:["Phường Cầu Diễn","Phường Đại Mỗ","Phường Mễ Trì","Phường Mỹ Đình 1","Phường Mỹ Đình 2","Phường Phú Đô","Phường Phương Canh","Phường Tây Mỗ","Phường Trung Văn","Phường Xuân Phương"]},
            {name:"Quận Bắc Từ Liêm",wards:["Phường Cổ Nhuế 1","Phường Cổ Nhuế 2","Phường Đông Ngạc","Phường Đức Thắng","Phường Liên Mạc","Phường Minh Khai","Phường Phú Diễn","Phường Phúc Diễn","Phường Tây Tựu","Phường Thụy Phương","Phường Thượng Cát","Phường Xuân Đỉnh","Phường Xuân Tảo"]},
            {name:"Quận Hà Đông",wards:["Phường Biên Giang","Phường Dương Nội","Phường Đồng Mai","Phường Hà Cầu","Phường Kiến Hưng","Phường La Khê","Phường Mộ Lao","Phường Phú La","Phường Phú Lãm","Phường Phú Lương","Phường Phúc La","Phường Quang Trung","Phường Vạn Phúc","Phường Văn Quán","Phường Yên Nghĩa"]},
            {name:"Thị xã Sơn Tây",wards:["Phường Lê Lợi","Phường Ngô Quyền","Phường Phú Thịnh","Phường Quang Trung","Phường Sơn Lộc","Phường Trung Hưng","Phường Viên Sơn","Phường Xuân Khanh"]},
            {name:"Huyện Ba Vì",wards:[]},
            {name:"Huyện Chương Mỹ",wards:[]},
            {name:"Huyện Đan Phượng",wards:[]},
            {name:"Huyện Đông Anh",wards:["Thị trấn Đông Anh","Xã Bắc Hồng","Xã Cổ Loa","Xã Đại Mạch","Xã Dục Tú","Xã Đông Hội","Xã Hải Bối","Xã Kim Chung","Xã Kim Nỗ","Xã Liên Hà","Xã Mai Lâm","Xã Nam Hồng","Xã Nguyên Khê","Xã Tàm Xá","Xã Thụy Lâm","Xã Tiên Dương","Xã Uy Nỗ","Xã Vân Hà","Xã Vân Nội","Xã Việt Hùng","Xã Vĩnh Ngọc","Xã Võng La","Xã Xuân Canh","Xã Xuân Nộn"]},
            {name:"Huyện Gia Lâm",wards:["Thị trấn Trâu Quỳ","Thị trấn Yên Viên","Xã Bát Tràng","Xã Cổ Bi","Xã Đặng Xá","Xã Đình Xuyên","Xã Đông Dư","Xã Dương Hà","Xã Dương Quang","Xã Dương Xá","Xã Kim Lan","Xã Kim Sơn","Xã Kiêu Kỵ","Xã Lệ Chi","Xã Ninh Hiệp","Xã Phú Thị","Xã Phù Đổng","Xã Trung Mầu","Xã Văn Đức"]},
            {name:"Huyện Hoài Đức",wards:[]},
            {name:"Huyện Mê Linh",wards:[]},
            {name:"Huyện Phú Xuyên",wards:[]},
            {name:"Huyện Sóc Sơn",wards:[]},
            {name:"Huyện Thạch Thất",wards:[]},
            {name:"Huyện Thanh Trì",wards:[]},
            {name:"Huyện Thường Tín",wards:[]},
            {name:"Huyện Ứng Hòa",wards:[]}
        ]
    },
    {
        name: "Đà Nẵng",
        districts: [
            {name:"Quận Hải Châu",wards:["Phường Bình Thuận","Phường Hải Châu","Phường Hòa Cường Bắc","Phường Hòa Cường Nam","Phường Hòa Thuận","Phường Nam Dương","Phường Thạch Thang","Phường Thuận Phước"]},
            {name:"Quận Thanh Khê",wards:["Phường An Khê","Phường Hà Tam Xuân","Phường Hòa Khê","Phường Tân Chính Gián","Phường Thạc Gián","Phường Thanh Khê Đông","Phường Thanh Khê Tây"]},
            {name:"Quận Sơn Trà",wards:["Phường An Hải Bắc","Phường An Hải Nam","Phường Mân Thái","Phường Nại Hiên Đông","Phường Phước Mỹ","Phường Thọ Quang"]},
            {name:"Quận Ngũ Hành Sơn",wards:["Phường Hòa Hải","Phường Hòa Quý","Phường Khuê Mỹ","Phường Mỹ An"]},
            {name:"Quận Liên Chiểu",wards:["Phường Hòa Hiệp Bắc","Phường Hòa Hiệp Nam","Phường Hòa Khánh Bắc","Phường Hòa Khánh Nam","Phường Hòa Minh"]},
            {name:"Quận Cẩm Lệ",wards:["Phường Hòa An","Phường Hòa Phát","Phường Hòa Thọ Đông","Phường Hòa Thọ Tây","Phường Hòa Xuân","Phường Khuê Trung"]},
            {name:"Huyện Hòa Vang",wards:["Xã Hòa Bắc","Xã Hòa Châu","Xã Hòa Khương","Xã Hòa Liên","Xã Hòa Nhơn","Xã Hòa Ninh","Xã Hòa Phong","Xã Hòa Phú","Xã Hòa Sơn","Xã Hòa Tiến"]},
            {name:"Huyện Hoàng Sa",wards:[]}
        ]
    },
    {
        name: "Hải Phòng",
        districts: [
            {name:"Quận Hồng Bàng",wards:["Phường Hoàng Văn Thụ","Phường Minh Khai","Phường Phan Bội Châu","Phường Phạm Hồng Thái","Phường Quán Toan","Phường Sở Dầu","Phường Thượng Lý","Phường Trại Cau"]},
            {name:"Quận Ngô Quyền",wards:["Phường Cầu Đất","Phường Đông Khê","Phường Gia Viên","Phường Lạc Viên","Phường Lê Lợi","Phường Máy Chai","Phường Máy Tơ","Phường Vạn Mỹ"]},
            {name:"Quận Lê Chân",wards:["Phường An Biên","Phường An Dương","Phường Cát Dài","Phường Đông Hải 1","Phường Đông Hải 2","Phường Hàng Kênh","Phường Kênh Dương","Phường Nghĩa Xá","Phường Niệm Nghĩa","Phường Trần Nguyên Hãn","Phường Trại Chuối"]},
            {name:"Quận Hải An",wards:["Phường Cát Bi","Phường Đằng Hải","Phường Đằng Lâm","Phường Đông Hải 1","Phường Đông Hải 2","Phường Nam Hải","Phường Thành Tô","Phường Tràng Cát"]},
            {name:"Quận Kiến An",wards:["Phường Bắc Sơn","Phường Đồng Hòa","Phường Lãm Hà","Phường Nam Sơn","Phường Phù Liễn","Phường Quán Trữ","Phường Trần Thành Ngọ","Phường Văn Đẩu"]},
            {name:"Quận Đồ Sơn",wards:["Phường Bàng La","Phường Hợp Đức","Phường Ngọc Hải","Phường Ngọc Xuyên","Phường Vạn Hương","Phường Vạn Sơn"]},
            {name:"Quận Dương Kinh",wards:["Phường Anh Dũng","Phường Đa Phúc","Phường Hải Thành","Phường Hòa Nghĩa","Phường Hưng Đạo","Phường Tân Thành"]},
            {name:"Huyện An Dương",wards:[]},
            {name:"Huyện An Lão",wards:[]},
            {name:"Huyện Bạch Long Vỹ",wards:[]},
            {name:"Huyện Cát Hải",wards:[]},
            {name:"Huyện Kiến Thụy",wards:[]},
            {name:"Huyện Tiên Lãng",wards:[]},
            {name:"Huyện Thủy Nguyên",wards:[]},
            {name:"Huyện Vĩnh Bảo",wards:[]}
        ]
    },
    {
        name: "Cần Thơ",
        districts: [
            {name:"Quận Ninh Kiều",wards:["Phường An Bình","Phường An Cư","Phường An Hòa","Phường An Khánh","Phường An Nghiệp","Phường An Phú","Phường Cái Khế","Phường Hưng Lợi","Phường Tân An","Phường Thới Bình","Phường Xuân Khánh"]},
            {name:"Quận Bình Thủy",wards:["Phường An Thới","Phường Bình Thủy","Phường Long Hòa","Phường Long Tuyền","Phường Thới An Đông","Phường Trà An","Phường Trà Nóc"]},
            {name:"Quận Cái Răng",wards:["Phường Ba Láng","Phường Hưng Phú","Phường Hưng Thạnh","Phường Lê Bình","Phường Phú Thứ","Phường Tân Phú","Phường Thường Thạnh"]},
            {name:"Quận Ô Môn",wards:["Phường Châu Văn Liêm","Phường Long Hưng","Phường Phước Thới","Phường Thới An","Phường Thới Hòa","Phường Thới Long","Phường Trường Lạc"]},
            {name:"Quận Thốt Nốt",wards:["Phường Tân Hưng","Phường Tân Lộc","Phường Thới Thuận","Phường Thốt Nốt","Phường Thuận An","Phường Trung Kiên","Phường Trung Nhứt","Phường Trung Thạnh"]},
            {name:"Huyện Cờ Đỏ",wards:[]},
            {name:"Huyện Phong Điền",wards:[]},
            {name:"Huyện Thới Lai",wards:[]},
            {name:"Huyện Vĩnh Thạnh",wards:[]}
        ]
    },
    {
        name: "Bình Dương",
        districts: [
            {name:"TP. Thủ Dầu Một",wards:["Phường Chánh Mỹ","Phường Chánh Nghĩa","Phường Định Hòa","Phường Hiệp An","Phường Hiệp Thành","Phường Hòa Phú","Phường Phú Cường","Phường Phú Hòa","Phường Phú Lợi","Phường Phú Mỹ","Phường Phú Tân","Phường Phú Thọ","Phường Tân An","Phường Tương Bình Hiệp"]},
            {name:"TP. Dĩ An",wards:["Phường An Bình","Phường Bình An","Phường Bình Thắng","Phường Dĩ An","Phường Đông Hòa","Phường Tân Bình","Phường Tân Đông Hiệp"]},
            {name:"TP. Thuận An",wards:["Phường An Phú","Phường An Sơn","Phường An Thạnh","Phường Bình Chuẩn","Phường Bình Hòa","Phường Bình Nhâm","Phường Hưng Định","Phường Lái Thiêu","Phường Thuận Giao","Phường Vĩnh Phú"]},
            {name:"TP. Bến Cát",wards:["Phường An Điền","Phường An Tây","Phường Chánh Phú Hòa","Phường Hòa Lợi","Phường Mỹ Phước","Phường Phú An","Phường Thới Hòa","Phường Tân Định"]},
            {name:"TX. Tân Uyên",wards:["Phường Khánh Bình","Phường Phú Chánh","Phường Tân Hiệp","Phường Tân Phước Khánh","Phường Thái Hòa","Phường Uyên Hưng","Phường Vĩnh Tân"]},
            {name:"Huyện Bàu Bàng",wards:[]},
            {name:"Huyện Bắc Tân Uyên",wards:[]},
            {name:"Huyện Dầu Tiếng",wards:[]},
            {name:"Huyện Phú Giáo",wards:[]}
        ]
    },
    {
        name: "Đồng Nai",
        districts: [
            {name:"TP. Biên Hòa",wards:["Phường An Bình","Phường Bình Đa","Phường Bửu Hòa","Phường Bửu Long","Phường Hòa Bình","Phường Hố Nai","Phường Long Bình","Phường Long Bình Tân","Phường Long Bình Phú","Phường Quyết Thắng","Phường Tân Biên","Phường Tân Hiệp","Phường Tân Hòa","Phường Tân Mai","Phường Tân Phong","Phường Tân Tiến","Phường Tân Vạn","Phường Thống Nhất","Phường Trung Dũng","Phường Trảng Dài"]},
            {name:"TP. Long Khánh",wards:["Phường Bảo Quang","Phường Bảo Vinh","Phường Phú Bình","Phường Suối Tre","Phường Xuân An","Phường Xuân Bình","Phường Xuân Hòa","Phường Xuân Lập","Phường Xuân Tân","Phường Xuân Thanh"]},
            {name:"Huyện Cẩm Mỹ",wards:[]},
            {name:"Huyện Định Quán",wards:[]},
            {name:"Huyện Long Thành",wards:[]},
            {name:"Huyện Nhơn Trạch",wards:[]},
            {name:"Huyện Tân Phú",wards:[]},
            {name:"Huyện Thống Nhất",wards:[]},
            {name:"Huyện Trảng Bom",wards:[]},
            {name:"Huyện Vĩnh Cửu",wards:[]},
            {name:"Huyện Xuân Lộc",wards:[]}
        ]
    },
    {
        name: "Bà Rịa - Vũng Tàu",
        districts: [
            {name:"TP. Vũng Tàu",wards:["Phường 1","Phường 2","Phường 3","Phường 4","Phường 5","Phường 6","Phường 7","Phường 8","Phường 9","Phường 10","Phường 11","Phường 12","Phường Nguyễn An Ninh","Phường Rạch Dừa","Phường Thắng Nhất","Phường Thắng Nhì","Phường Thắng Tam"]},
            {name:"TX. Phú Mỹ",wards:["Phường Hắc Dịch","Phường Mỹ Xuân","Phường Phú Mỹ","Phường Phước Hòa","Phường Tân Hòa","Phường Tân Phước"]},
            {name:"TP. Bà Rịa",wards:["Phường Kim Dinh","Phường Long Hương","Phường Long Tâm","Phường Long Toàn","Phường Phước Hiệp","Phường Phước Nguyên","Phường Phước Trung","Phường Tân Hưng"]},
            {name:"Huyện Châu Đức",wards:[]},
            {name:"Huyện Côn Đảo",wards:[]},
            {name:"Huyện Đất Đỏ",wards:[]},
            {name:"Huyện Long Điền",wards:[]},
            {name:"Huyện Xuyên Mộc",wards:[]}
        ]
    },
    {
        name: "Khánh Hòa",
        districts: [
            {name:"TP. Nha Trang",wards:["Phường Lộc Thọ","Phường Ngọc Hiệp","Phường Phước Hải","Phường Phước Hòa","Phường Phước Long","Phường Phước Tân","Phường Phước Tiến","Phường Tân Lập","Phường Vạn Phước","Phường Vạn Thắng","Phường Vĩnh Hải","Phường Vĩnh Hòa","Phường Vĩnh Nguyên","Phường Vĩnh Phước","Phường Vĩnh Thọ","Phường Vĩnh Trường","Phường Xương Huân"]},
            {name:"TX. Ninh Hòa",wards:[]},
            {name:"TP. Cam Ranh",wards:[]},
            {name:"Huyện Cam Lâm",wards:[]},
            {name:"Huyện Diên Khánh",wards:[]},
            {name:"Huyện Khánh Sơn",wards:[]},
            {name:"Huyện Khánh Vĩnh",wards:[]},
            {name:"Huyện Vạn Ninh",wards:[]},
            {name:"Huyện Trường Sa",wards:[]}
        ]
    },
    {
        name: "Lâm Đồng",
        districts: [
            {name:"TP. Đà Lạt",wards:["Phường 1","Phường 2","Phường 3","Phường 4","Phường 5","Phường 6","Phường 7","Phường 8","Phường 9","Phường 10","Phường 11","Phường 12","Xã Tà Nung","Xã Xuân Thọ","Xã Xuân Trường"]},
            {name:"TP. Bảo Lộc",wards:["Phường 1","Phường 2","Phường B'Lao","Phường Lộc Phát","Phường Lộc Sơn","Phường Lộc Tiến"]},
            {name:"Huyện Bảo Lâm",wards:[]},
            {name:"Huyện Cát Tiên",wards:[]},
            {name:"Huyện Di Linh",wards:[]},
            {name:"Huyện Đạ Huoai",wards:[]},
            {name:"Huyện Đạ Tẻh",wards:[]},
            {name:"Huyện Đam Rông",wards:[]},
            {name:"Huyện Đơn Dương",wards:[]},
            {name:"Huyện Đức Trọng",wards:[]},
            {name:"Huyện Lạc Dương",wards:[]},
            {name:"Huyện Lâm Hà",wards:[]}
        ]
    },
    {
        name: "Bình Thuận",
        districts: [
            {name:"TP. Phan Thiết",wards:["Phường Bình Hưng","Phường Đức Long","Phường Đức Nghĩa","Phường Đức Thắng","Phường Hải Khánh","Phường Hưng Long","Phường Lạc Đạo","Phường Mũi Né","Phường Phú Hài","Phường Phú Tài","Phường Phú Thủy","Phường Phú Trinh","Phường Thanh Hải","Phường Xuân An"]},
            {name:"TX. La Gi",wards:[]},
            {name:"Huyện Bắc Bình",wards:[]},
            {name:"Huyện Đức Linh",wards:[]},
            {name:"Huyện Hàm Tân",wards:[]},
            {name:"Huyện Hàm Thuận Bắc",wards:[]},
            {name:"Huyện Hàm Thuận Nam",wards:[]},
            {name:"Huyện Phú Quý",wards:[]},
            {name:"Huyện Tánh Linh",wards:[]}
        ]
    },
    {
        name: "Ninh Thuận",
        districts: [
            {name:"TP. Phan Rang - Tháp Chàm",wards:["Phường Bảo An","Phường Đài Sơn","Phường Đạo Long","Phường Đô Vinh","Phường Kinh Dinh","Phường Mỹ Bình","Phường Mỹ Đông","Phường Mỹ Hải","Phường Phước Mỹ","Phường Tấn Tài","Phường Thanh Sơn","Phường Văn Hải"]},
            {name:"Huyện Bác Ái",wards:[]},
            {name:"Huyện Ninh Hải",wards:[]},
            {name:"Huyện Ninh Phước",wards:[]},
            {name:"Huyện Ninh Sơn",wards:[]},
            {name:"Huyện Thuận Bắc",wards:[]},
            {name:"Huyện Thuận Nam",wards:[]}
        ]
    },
    {
        name: "Đắk Lắk",
        districts: [
            {name:"TP. Buôn Ma Thuột",wards:["Phường An Bình","Phường Ban Mê","Phường Ea Tam","Phường Khánh Xuân","Phường Tân An","Phường Tân Hòa","Phường Tân Lập","Phường Tân Lợi","Phường Tân Thành","Phường Tân Tiến","Phường Thắng Lợi","Phường Thành Công","Phường Thành Nhật","Phường Thống Nhất"]},
            {name:"TX. Buôn Hồ",wards:[]},
            {name:"Huyện Buôn Đôn",wards:[]},
            {name:"Huyện Cư Kuin",wards:[]},
            {name:"Huyện Cư M'gar",wards:[]},
            {name:"Huyện Ea H'leo",wards:[]},
            {name:"Huyện Ea Kar",wards:[]},
            {name:"Huyện Ea Súp",wards:[]},
            {name:"Huyện Krông Ana",wards:[]},
            {name:"Huyện Krông Bông",wards:[]},
            {name:"Huyện Krông Búk",wards:[]},
            {name:"Huyện Krông Năng",wards:[]},
            {name:"Huyện Krông Pắc",wards:[]},
            {name:"Huyện Lắk",wards:[]},
            {name:"Huyện M'Đrắk",wards:[]}
        ]
    },
    {
        name: "Gia Lai",
        districts: [
            {name:"TP. Pleiku",wards:["Phường Diên Hồng","Phường Đống Đa","Phường Hoa Lư","Phường Hội Phú","Phường Hội Thương","Phường Ia Kring","Phường Phù Đổng","Phường Tây Sơn","Phường Thắng Lợi","Phường Thống Nhất","Phường Trà Bá","Phường Yên Đỗ"]},
            {name:"TX. An Khê",wards:[]},
            {name:"TX. Ayun Pa",wards:[]},
            {name:"Huyện Chư Păh",wards:[]},
            {name:"Huyện Chư Prông",wards:[]},
            {name:"Huyện Chư Pưh",wards:[]},
            {name:"Huyện Chư Sê",wards:[]},
            {name:"Huyện Đak Đoa",wards:[]},
            {name:"Huyện Đắk Pơ",wards:[]},
            {name:"Huyện Đức Cơ",wards:[]},
            {name:"Huyện Ia Grai",wards:[]},
            {name:"Huyện Ia Pa",wards:[]},
            {name:"Huyện K'Bang",wards:[]},
            {name:"Huyện Kông Chro",wards:[]},
            {name:"Huyện Krông Pa",wards:[]},
            {name:"Huyện Mang Yang",wards:[]},
            {name:"Huyện Phú Thiện",wards:[]}
        ]
    },
    {
        name: "Kon Tum",
        districts: [
            {name:"TP. Kon Tum",wards:["Phường Duy Tân","Phường Lê Lợi","Phường Ngô Mây","Phường Nguyễn Trãi","Phường Quyết Thắng","Phường Thắng Lợi","Phường Thống Nhất","Phường Trần Hưng Đạo","Phường Trường Chinh"]},
            {name:"Huyện Đắk Glei",wards:[]},
            {name:"Huyện Đắk Hà",wards:[]},
            {name:"Huyện Đắk Tô",wards:[]},
            {name:"Huyện Ia H'Drai",wards:[]},
            {name:"Huyện Kon Plông",wards:[]},
            {name:"Huyện Kon Rẫy",wards:[]},
            {name:"Huyện Ngọc Hồi",wards:[]},
            {name:"Huyện Sa Thầy",wards:[]},
            {name:"Huyện Tu Mơ Rông",wards:[]}
        ]
    },
    {
        name: "Đắk Nông",
        districts: [
            {name:"TP. Gia Nghĩa",wards:["Phường Nghĩa Đức","Phường Nghĩa Phú","Phường Nghĩa Tân","Phường Nghĩa Thành","Phường Nghĩa Trung"]},
            {name:"Huyện Cư Jút",wards:[]},
            {name:"Huyện Đắk Glong",wards:[]},
            {name:"Huyện Đắk Mil",wards:[]},
            {name:"Huyện Đắk R'Lấp",wards:[]},
            {name:"Huyện Đắk Song",wards:[]},
            {name:"Huyện Krông Nô",wards:[]},
            {name:"Huyện Tuy Đức",wards:[]}
        ]
    },
    {
        name: "Bình Phước",
        districts: [
            {name:"TP. Đồng Xoài",wards:["Phường Tân Bình","Phường Tân Đồng","Phường Tân Phú","Phường Tân Thiện","Phường Tiến Thành"]},
            {name:"TX. Bình Long",wards:[]},
            {name:"TX. Chơn Thành",wards:[]},
            {name:"TX. Phước Long",wards:[]},
            {name:"Huyện Bù Đăng",wards:[]},
            {name:"Huyện Bù Đốp",wards:[]},
            {name:"Huyện Bù Gia Mập",wards:[]},
            {name:"Huyện Đồng Phú",wards:[]},
            {name:"Huyện Hớn Quản",wards:[]},
            {name:"Huyện Lộc Ninh",wards:[]},
            {name:"Huyện Phú Riềng",wards:[]}
        ]
    },
    {
        name: "Tây Ninh",
        districts: [
            {name:"TP. Tây Ninh",wards:["Phường 1","Phường 2","Phường 3","Phường 4","Phường Hiệp Ninh","Phường IV","Phường Ninh Sơn","Phường Ninh Thạnh"]},
            {name:"Huyện Bến Cầu",wards:[]},
            {name:"Huyện Châu Thành",wards:[]},
            {name:"Huyện Dương Minh Châu",wards:[]},
            {name:"Huyện Gò Dầu",wards:[]},
            {name:"Huyện Hòa Thành",wards:[]},
            {name:"Huyện Tân Biên",wards:[]},
            {name:"Huyện Tân Châu",wards:[]},
            {name:"Huyện Trảng Bàng",wards:[]}
        ]
    },
    {
        name: "Long An",
        districts: [
            {name:"TP. Tân An",wards:["Phường 1","Phường 2","Phường 3","Phường 4","Phường 5","Phường 6","Phường 7","Phường Khánh Hậu","Phường Tân Khánh"]},
            {name:"TX. Kiến Tường",wards:[]},
            {name:"Huyện Bến Lức",wards:[]},
            {name:"Huyện Cần Đước",wards:[]},
            {name:"Huyện Cần Giuộc",wards:[]},
            {name:"Huyện Châu Thành",wards:[]},
            {name:"Huyện Đức Hòa",wards:[]},
            {name:"Huyện Đức Huệ",wards:[]},
            {name:"Huyện Mộc Hóa",wards:[]},
            {name:"Huyện Tân Hưng",wards:[]},
            {name:"Huyện Tân Thạnh",wards:[]},
            {name:"Huyện Tân Trụ",wards:[]},
            {name:"Huyện Thạnh Hóa",wards:[]},
            {name:"Huyện Thủ Thừa",wards:[]},
            {name:"Huyện Vĩnh Hưng",wards:[]}
        ]
    },
    {
        name: "Tiền Giang",
        districts: [
            {name:"TP. Mỹ Tho",wards:["Phường 1","Phường 2","Phường 3","Phường 4","Phường 5","Phường 6","Phường 7","Phường 8","Phường 9","Phường 10","Phường Đạo Thạnh","Phường Mỹ Phong","Phường Phú Khương","Phường Tân Long","Phường Trung An"]},
            {name:"TX. Cai Lậy",wards:[]},
            {name:"TX. Gò Công",wards:[]},
            {name:"Huyện Cái Bè",wards:[]},
            {name:"Huyện Cai Lậy",wards:[]},
            {name:"Huyện Châu Thành",wards:[]},
            {name:"Huyện Chợ Gạo",wards:[]},
            {name:"Huyện Gò Công Đông",wards:[]},
            {name:"Huyện Gò Công Tây",wards:[]},
            {name:"Huyện Tân Phú Đông",wards:[]},
            {name:"Huyện Tân Phước",wards:[]}
        ]
    },
    {
        name: "Bến Tre",
        districts: [
            {name:"TP. Bến Tre",wards:["Phường 1","Phường 2","Phường 3","Phường 4","Phường 5","Phường 6","Phường 7","Phường 8","Phường An Hội","Phường Phú Khương","Phường Phú Tân"]},
            {name:"Huyện Ba Tri",wards:[]},
            {name:"Huyện Bình Đại",wards:[]},
            {name:"Huyện Châu Thành",wards:[]},
            {name:"Huyện Chợ Lách",wards:[]},
            {name:"Huyện Giồng Trôm",wards:[]},
            {name:"Huyện Mỏ Cày Bắc",wards:[]},
            {name:"Huyện Mỏ Cày Nam",wards:[]},
            {name:"Huyện Thạnh Phú",wards:[]}
        ]
    },
    {
        name: "Vĩnh Long",
        districts: [
            {name:"TP. Vĩnh Long",wards:["Phường 1","Phường 2","Phường 3","Phường 4","Phường 5","Phường 8","Phường 9","Phường Đông Thuận","Phường Tân Hội","Phường Tân Ngãi"]},
            {name:"TX. Bình Minh",wards:[]},
            {name:"Huyện Bình Tân",wards:[]},
            {name:"Huyện Long Hồ",wards:[]},
            {name:"Huyện Mang Thít",wards:[]},
            {name:"Huyện Tam Bình",wards:[]},
            {name:"Huyện Trà Ôn",wards:[]},
            {name:"Huyện Vũng Liêm",wards:[]}
        ]
    },
    {
        name: "Trà Vinh",
        districts: [
            {name:"TP. Trà Vinh",wards:["Phường 1","Phường 2","Phường 3","Phường 4","Phường 5","Phường 6","Phường 7","Phường 8","Phường 9"]},
            {name:"TX. Duyên Hải",wards:[]},
            {name:"Huyện Càng Long",wards:[]},
            {name:"Huyện Cầu Kè",wards:[]},
            {name:"Huyện Cầu Ngang",wards:[]},
            {name:"Huyện Châu Thành",wards:[]},
            {name:"Huyện Duyên Hải",wards:[]},
            {name:"Huyện Tiểu Cần",wards:[]},
            {name:"Huyện Trà Cú",wards:[]}
        ]
    },
    {
        name: "Sóc Trăng",
        districts: [
            {name:"TP. Sóc Trăng",wards:["Phường 1","Phường 2","Phường 3","Phường 4","Phường 5","Phường 6","Phường 7","Phường 8","Phường 9","Phường 10"]},
            {name:"TX. Ngã Năm",wards:[]},
            {name:"TX. Vĩnh Châu",wards:[]},
            {name:"Huyện Châu Thành",wards:[]},
            {name:"Huyện Cù Lao Dung",wards:[]},
            {name:"Huyện Kế Sách",wards:[]},
            {name:"Huyện Long Phú",wards:[]},
            {name:"Huyện Mỹ Tú",wards:[]},
            {name:"Huyện Mỹ Xuyên",wards:[]},
            {name:"Huyện Ngã Năm",wards:[]},
            {name:"Huyện Thạnh Trị",wards:[]},
            {name:"Huyện Trần Đề",wards:[]}
        ]
    },
    {
        name: "Bạc Liêu",
        districts: [
            {name:"TP. Bạc Liêu",wards:["Phường 1","Phường 2","Phường 3","Phường 5","Phường 7","Phường 8","Phường Nhà Mát"]},
            {name:"TX. Giá Rai",wards:[]},
            {name:"Huyện Đông Hải",wards:[]},
            {name:"Huyện Hòa Bình",wards:[]},
            {name:"Huyện Hồng Dân",wards:[]},
            {name:"Huyện Phước Long",wards:[]},
            {name:"Huyện Vĩnh Lợi",wards:[]}
        ]
    },
    {
        name: "Cà Mau",
        districts: [
            {name:"TP. Cà Mau",wards:["Phường 1","Phường 2","Phường 4","Phường 5","Phường 6","Phường 7","Phường 8","Phường 9","Phường Tân Thành","Phường Tân Xuyên"]},
            {name:"Huyện Cái Nước",wards:[]},
            {name:"Huyện Đầm Dơi",wards:[]},
            {name:"Huyện Năm Căn",wards:[]},
            {name:"Huyện Ngọc Hiển",wards:[]},
            {name:"Huyện Phú Tân",wards:[]},
            {name:"Huyện Thới Bình",wards:[]},
            {name:"Huyện Trần Văn Thời",wards:[]},
            {name:"Huyện U Minh",wards:[]}
        ]
    },
    {
        name: "Kiên Giang",
        districts: [
            {name:"TP. Rạch Giá",wards:["Phường An Bình","Phường An Hòa","Phường Bình Xuân","Phường Đông Hồ","Phường Rạch Sỏi","Phường Vĩnh Bảo","Phường Vĩnh Hiệp","Phường Vĩnh Lạc","Phường Vĩnh Lợi","Phường Vĩnh Quang","Phường Vĩnh Thanh","Phường Vĩnh Thanh Vân"]},
            {name:"TP. Hà Tiên",wards:[]},
            {name:"TX. Phú Quốc",wards:["Phường An Thới","Phường Dương Đông","Xã Bãi Thơm","Xã Cửa Cạn","Xã Cửa Dương","Xã Dương Tơ","Xã Gành Dầu","Xã Hàm Ninh","Xã Thổ Châu"]},
            {name:"Huyện An Biên",wards:[]},
            {name:"Huyện An Minh",wards:[]},
            {name:"Huyện Châu Thành",wards:[]},
            {name:"Huyện Giang Thành",wards:[]},
            {name:"Huyện Giồng Riềng",wards:[]},
            {name:"Huyện Gò Quao",wards:[]},
            {name:"Huyện Hòn Đất",wards:[]},
            {name:"Huyện Kiên Hải",wards:[]},
            {name:"Huyện Kiên Lương",wards:[]},
            {name:"Huyện Tân Hiệp",wards:[]},
            {name:"Huyện U Minh Thượng",wards:[]},
            {name:"Huyện Vĩnh Thuận",wards:[]}
        ]
    },
    {
        name: "An Giang",
        districts: [
            {name:"TP. Long Xuyên",wards:["Phường Bình Đức","Phường Bình Khánh","Phường Đông Xuyên","Phường Mỹ Bình","Phường Mỹ Long","Phường Mỹ Phước","Phường Mỹ Quý","Phường Mỹ Thạnh","Phường Mỹ Xuyên"]},
            {name:"TP. Châu Đốc",wards:["Phường Châu Phú A","Phường Châu Phú B","Phường Núi Sam","Phường Vĩnh Mỹ","Phường Vĩnh Ngươn"]},
            {name:"TX. Tân Châu",wards:[]},
            {name:"Huyện An Phú",wards:[]},
            {name:"Huyện Châu Phú",wards:[]},
            {name:"Huyện Châu Thành",wards:[]},
            {name:"Huyện Chợ Mới",wards:[]},
            {name:"Huyện Phú Tân",wards:[]},
            {name:"Huyện Thoại Sơn",wards:[]},
            {name:"Huyện Tịnh Biên",wards:[]},
            {name:"Huyện Tri Tôn",wards:[]}
        ]
    },
    {
        name: "Đồng Tháp",
        districts: [
            {name:"TP. Cao Lãnh",wards:["Phường 1","Phường 2","Phường 3","Phường 4","Phường 6","Phường 11","Phường Hòa Thuận","Phường Mỹ Phú","Phường Tân Thuận Đông","Phường Tân Thuận Tây"]},
            {name:"TP. Sa Đéc",wards:[]},
            {name:"TX. Hồng Ngự",wards:[]},
            {name:"Huyện Cao Lãnh",wards:[]},
            {name:"Huyện Châu Thành",wards:[]},
            {name:"Huyện Hồng Ngự",wards:[]},
            {name:"Huyện Lai Vung",wards:[]},
            {name:"Huyện Lấp Vò",wards:[]},
            {name:"Huyện Tam Nông",wards:[]},
            {name:"Huyện Tân Hồng",wards:[]},
            {name:"Huyện Tháp Mười",wards:[]}
        ]
    },
    {
        name: "Hậu Giang",
        districts: [
            {name:"TP. Vị Thanh",wards:["Phường 1","Phường 3","Phường 4","Phường 5","Phường 7","Phường Thuận An"]},
            {name:"TX. Long Mỹ",wards:[]},
            {name:"TX. Ngã Bảy",wards:[]},
            {name:"Huyện Châu Thành",wards:[]},
            {name:"Huyện Châu Thành A",wards:[]},
            {name:"Huyện Long Mỹ",wards:[]},
            {name:"Huyện Phụng Hiệp",wards:[]},
            {name:"Huyện Vị Thủy",wards:[]}
        ]
    },
    {
        name: "Thừa Thiên Huế",
        districts: [
            {name:"TP. Huế",wards:["Phường An Cựu","Phường An Đông","Phường An Hòa","Phường An Tây","Phường Đông Ba","Phường Gia Hội","Phường Hương Long","Phường Hương Sơ","Phường Kim Long","Phường Phú Bình","Phường Phú Cát","Phường Phú Hậu","Phường Phú Hiệp","Phường Phú Hòa","Phường Phú Hội","Phường Phú Nhuận","Phường Phú Thuận","Phường Phước Vĩnh","Phường Tây Lộc","Phường Thuận Hòa","Phường Thuận Lộc","Phường Thuận Thành","Phường Trường An","Phường Tứ Hạ","Phường Vĩ Dạ","Phường Vĩnh Ninh","Phường Xuân Phú"]},
            {name:"TX. Hương Thủy",wards:[]},
            {name:"TX. Hương Trà",wards:[]},
            {name:"Huyện A Lưới",wards:[]},
            {name:"Huyện Phong Điền",wards:[]},
            {name:"Huyện Nam Đông",wards:[]},
            {name:"Huyện Phú Lộc",wards:[]},
            {name:"Huyện Phú Vang",wards:[]},
            {name:"Huyện Quảng Điền",wards:[]}
        ]
    },
    {
        name: "Quảng Nam",
        districts: [
            {name:"TP. Tam Kỳ",wards:["Phường An Mỹ","Phường An Sơn","Phường An Xuân","Phường Hòa Hương","Phường Phước Hòa","Phường Tân Thạnh","Phường Trường Xuân"]},
            {name:"TP. Hội An",wards:["Phường Cẩm An","Phường Cẩm Châu","Phường Cẩm Nam","Phường Cẩm Phô","Phường Cẩm Thanh","Phường Minh An","Phường Sơn Phong","Phường Tân An","Phường Thanh Hà"]},
            {name:"TX. Điện Bàn",wards:[]},
            {name:"Huyện Bắc Trà My",wards:[]},
            {name:"Huyện Duy Xuyên",wards:[]},
            {name:"Huyện Đại Lộc",wards:[]},
            {name:"Huyện Đông Giang",wards:[]},
            {name:"Huyện Hiệp Đức",wards:[]},
            {name:"Huyện Nam Giang",wards:[]},
            {name:"Huyện Nam Trà My",wards:[]},
            {name:"Huyện Nông Sơn",wards:[]},
            {name:"Huyện Núi Thành",wards:[]},
            {name:"Huyện Phú Ninh",wards:[]},
            {name:"Huyện Quế Sơn",wards:[]},
            {name:"Huyện Tây Giang",wards:[]},
            {name:"Huyện Thăng Bình",wards:[]},
            {name:"Huyện Tiên Phước",wards:[]}
        ]
    },
    {
        name: "Quảng Ngãi",
        districts: [
            {name:"TP. Quảng Ngãi",wards:["Phường Chánh Lộ","Phường Lê Hồng Phong","Phường Nghĩa Chánh","Phường Nghĩa Lộ","Phường Nghĩa Tân","Phường Nguyễn Nghiêm","Phường Quảng Phú","Phường Trần Hưng Đạo","Phường Trần Phú"]},
            {name:"TX. Đức Phổ",wards:[]},
            {name:"Huyện Ba Tơ",wards:[]},
            {name:"Huyện Bình Sơn",wards:[]},
            {name:"Huyện Đức Phổ",wards:[]},
            {name:"Huyện Lý Sơn",wards:[]},
            {name:"Huyện Minh Long",wards:[]},
            {name:"Huyện Mộ Đức",wards:[]},
            {name:"Huyện Nghĩa Hành",wards:[]},
            {name:"Huyện Sơn Hà",wards:[]},
            {name:"Huyện Sơn Tịnh",wards:[]},
            {name:"Huyện Sơn Tây",wards:[]},
            {name:"Huyện Tây Trà",wards:[]},
            {name:"Huyện Trà Bồng",wards:[]},
            {name:"Huyện Tư Nghĩa",wards:[]}
        ]
    },
    {
        name: "Bình Định",
        districts: [
            {name:"TP. Quy Nhơn",wards:["Phường Bùi Thị Xuân","Phường Đống Đa","Phường Ghềnh Ráng","Phường Hải Cảng","Phường Lê Hồng Phong","Phường Lê Lợi","Phường Lý Thường Kiệt","Phường Ngô Mây","Phường Nguyễn Văn Cừ","Phường Nhơn Bình","Phường Nhơn Phú","Phường Quang Trung","Phường Thị Nại","Phường Trần Hưng Đạo","Phường Trần Phú"]},
            {name:"TX. An Nhơn",wards:[]},
            {name:"TX. Hoài Nhơn",wards:[]},
            {name:"Huyện An Lão",wards:[]},
            {name:"Huyện Hoài Ân",wards:[]},
            {name:"Huyện Phù Cát",wards:[]},
            {name:"Huyện Phù Mỹ",wards:[]},
            {name:"Huyện Tây Sơn",wards:[]},
            {name:"Huyện Tuy Phước",wards:[]},
            {name:"Huyện Vân Canh",wards:[]},
            {name:"Huyện Vĩnh Thạnh",wards:[]}
        ]
    },
    {
        name: "Phú Yên",
        districts: [
            {name:"TP. Tuy Hòa",wards:["Phường 1","Phường 2","Phường 3","Phường 4","Phường 5","Phường 6","Phường 7","Phường 8","Phường 9","Phường Phú Đông","Phường Phú Lâm","Phường Phú Thạnh"]},
            {name:"TX. Đông Hòa",wards:[]},
            {name:"TX. Sông Cầu",wards:[]},
            {name:"Huyện Đồng Xuân",wards:[]},
            {name:"Huyện Phú Hòa",wards:[]},
            {name:"Huyện Sơn Hòa",wards:[]},
            {name:"Huyện Sông Hinh",wards:[]},
            {name:"Huyện Tây Hòa",wards:[]},
            {name:"Huyện Tuy An",wards:[]}
        ]
    },
    {
        name: "Quảng Bình",
        districts: [
            {name:"TP. Đồng Hới",wards:["Phường Bắc Lý","Phường Đồng Mỹ","Phường Đồng Phú","Phường Đồng Sơn","Phường Hải Đình","Phường Hải Thành","Phường Nam Lý","Phường Phú Hải"]},
            {name:"TX. Ba Đồn",wards:[]},
            {name:"Huyện Bố Trạch",wards:[]},
            {name:"Huyện Lệ Thủy",wards:[]},
            {name:"Huyện Minh Hóa",wards:[]},
            {name:"Huyện Quảng Ninh",wards:[]},
            {name:"Huyện Quảng Trạch",wards:[]},
            {name:"Huyện Tuyên Hóa",wards:[]}
        ]
    },
    {
        name: "Quảng Trị",
        districts: [
            {name:"TP. Đông Hà",wards:["Phường 1","Phường 2","Phường 3","Phường 4","Phường 5","Phường Đông Giang","Phường Đông Lễ","Phường Đông Lương","Phường Đông Thanh"]},
            {name:"TX. Quảng Trị",wards:[]},
            {name:"Huyện Cam Lộ",wards:[]},
            {name:"Huyện Đa Krông",wards:[]},
            {name:"Huyện Gio Linh",wards:[]},
            {name:"Huyện Hải Lăng",wards:[]},
            {name:"Huyện Hướng Hóa",wards:[]},
            {name:"Huyện Triệu Phong",wards:[]},
            {name:"Huyện Vĩnh Linh",wards:[]}
        ]
    },
    {
        name: "Nghệ An",
        districts: [
            {name:"TP. Vinh",wards:["Phường Bến Thủy","Phường Cửa Nam","Phường Đội Cung","Phường Hà Huy Tập","Phường Hưng Bình","Phường Hưng Dũng","Phường Hưng Phúc","Phường Lê Lợi","Phường Lê Mao","Phường Quán Bàu","Phường Quang Phú","Phường Trung Đô","Phường Trường Thi","Phường Vinh Tân"]},
            {name:"TX. Cửa Lò",wards:[]},
            {name:"TX. Hoàng Mai",wards:[]},
            {name:"TX. Thái Hòa",wards:[]},
            {name:"Huyện Anh Sơn",wards:[]},
            {name:"Huyện Con Cuông",wards:[]},
            {name:"Huyện Diễn Châu",wards:[]},
            {name:"Huyện Đô Lương",wards:[]},
            {name:"Huyện Hưng Nguyên",wards:[]},
            {name:"Huyện Kỳ Sơn",wards:[]},
            {name:"Huyện Nam Đàn",wards:[]},
            {name:"Huyện Nghi Lộc",wards:[]},
            {name:"Huyện Nghĩa Đàn",wards:[]},
            {name:"Huyện Quế Phong",wards:[]},
            {name:"Huyện Quỳ Châu",wards:[]},
            {name:"Huyện Quỳ Hợp",wards:[]},
            {name:"Huyện Quỳnh Lưu",wards:[]},
            {name:"Huyện Tân Kỳ",wards:[]},
            {name:"Huyện Thanh Chương",wards:[]},
            {name:"Huyện Tương Dương",wards:[]},
            {name:"Huyện Yên Thành",wards:[]}
        ]
    },
    {
        name: "Hà Tĩnh",
        districts: [
            {name:"TP. Hà Tĩnh",wards:["Phường Bắc Hà","Phường Đại Nài","Phường Hà Huy Tập","Phường Nam Hà","Phường Nguyễn Du","Phường Tân Giang","Phường Thạch Linh","Phường Thạch Quý","Phường Trần Phú","Phường Văn Yên"]},
            {name:"TX. Hồng Lĩnh",wards:[]},
            {name:"TX. Kỳ Anh",wards:[]},
            {name:"Huyện Cẩm Xuyên",wards:[]},
            {name:"Huyện Can Lộc",wards:[]},
            {name:"Huyện Đức Thọ",wards:[]},
            {name:"Huyện Hương Khê",wards:[]},
            {name:"Huyện Hương Sơn",wards:[]},
            {name:"Huyện Kỳ Anh",wards:[]},
            {name:"Huyện Lộc Hà",wards:[]},
            {name:"Huyện Nghi Xuân",wards:[]},
            {name:"Huyện Thạch Hà",wards:[]},
            {name:"Huyện Vũ Quang",wards:[]}
        ]
    },
    {
        name: "Thanh Hóa",
        districts: [
            {name:"TP. Thanh Hóa",wards:["Phường An Hưng","Phường Ba Đình","Phường Điện Biên","Phường Đông Cương","Phường Đông Hương","Phường Đông Sơn","Phường Đông Thọ","Phường Đông Vệ","Phường Hàm Rồng","Phường Lam Sơn","Phường Nam Ngạn","Phường Ngọc Trạo","Phường Phú Sơn","Phường Quảng Hưng","Phường Quảng Thành","Phường Quảng Thắng","Phường Tào Xuyên","Phường Thiệu Dương","Phường Trường Thi"]},
            {name:"TX. Bỉm Sơn",wards:[]},
            {name:"TX. Sầm Sơn",wards:[]},
            {name:"Huyện Bá Thước",wards:[]},
            {name:"Huyện Cẩm Thủy",wards:[]},
            {name:"Huyện Đông Sơn",wards:[]},
            {name:"Huyện Hà Trung",wards:[]},
            {name:"Huyện Hậu Lộc",wards:[]},
            {name:"Huyện Hoằng Hóa",wards:[]},
            {name:"Huyện Lang Chánh",wards:[]},
            {name:"Huyện Mường Lát",wards:[]},
            {name:"Huyện Nga Sơn",wards:[]},
            {name:"Huyện Ngọc Lặc",wards:[]},
            {name:"Huyện Như Thanh",wards:[]},
            {name:"Huyện Như Xuân",wards:[]},
            {name:"Huyện Nông Cống",wards:[]},
            {name:"Huyện Quan Hóa",wards:[]},
            {name:"Huyện Quan Sơn",wards:[]},
            {name:"Huyện Quảng Xương",wards:[]},
            {name:"Huyện Thạch Thành",wards:[]},
            {name:"Huyện Thiệu Hóa",wards:[]},
            {name:"Huyện Thọ Xuân",wards:[]},
            {name:"Huyện Thường Xuân",wards:[]},
            {name:"Huyện Tĩnh Gia",wards:[]},
            {name:"Huyện Triệu Sơn",wards:[]},
            {name:"Huyện Vĩnh Lộc",wards:[]},
            {name:"Huyện Yên Định",wards:[]}
        ]
    },
    {
        name: "Ninh Bình",
        districts: [
            {name:"TP. Ninh Bình",wards:["Phường Bích Đào","Phường Đông Thành","Phường Nam Bình","Phường Nam Thành","Phường Ninh Khánh","Phường Ninh Phong","Phường Ninh Sơn","Phường Phúc Thành","Phường Tân Thành","Phường Thanh Bình"]},
            {name:"TP. Tam Điệp",wards:[]},
            {name:"Huyện Gia Viễn",wards:[]},
            {name:"Huyện Hoa Lư",wards:[]},
            {name:"Huyện Kim Sơn",wards:[]},
            {name:"Huyện Nho Quan",wards:[]},
            {name:"Huyện Yên Khánh",wards:[]},
            {name:"Huyện Yên Mô",wards:[]}
        ]
    },
    {
        name: "Nam Định",
        districts: [
            {name:"TP. Nam Định",wards:["Phường Bà Triệu","Phường Cửa Bắc","Phường Cửa Nam","Phường Hạ Long","Phường Lộc Hạ","Phường Lộc Vượng","Phường Mỹ Xá","Phường Năng Tĩnh","Phường Ngô Quyền","Phường Nguyễn Du","Phường Phan Đình Phùng","Phường Quang Trung","Phường Thống Nhất","Phường Trần Đăng Ninh","Phường Trần Đăng Ninh","Phường Trần Hưng Đạo","Phường Trần Quang Khải","Phường Trần Tế Xương","Phường Vị Hoàng","Phường Vị Xuyên"]},
            {name:"Huyện Giao Thủy",wards:[]},
            {name:"Huyện Hải Hậu",wards:[]},
            {name:"Huyện Mỹ Lộc",wards:[]},
            {name:"Huyện Nam Trực",wards:[]},
            {name:"Huyện Nghĩa Hưng",wards:[]},
            {name:"Huyện Trực Ninh",wards:[]},
            {name:"Huyện Vụ Bản",wards:[]},
            {name:"Huyện Xuân Trường",wards:[]},
            {name:"Huyện Ý Yên",wards:[]}
        ]
    },
    {
        name: "Thái Bình",
        districts: [
            {name:"TP. Thái Bình",wards:["Phường Bồ Xuyên","Phường Đề Thám","Phường Hoàng Diệu","Phường Kỳ Bá","Phường Lê Hồng Phong","Phường Phú Khánh","Phường Quang Trung","Phường Tiền Phong","Phường Trần Hưng Đạo","Phường Trần Lãm"]},
            {name:"Huyện Đông Hưng",wards:[]},
            {name:"Huyện Hưng Hà",wards:[]},
            {name:"Huyện Kiến Xương",wards:[]},
            {name:"Huyện Quỳnh Phụ",wards:[]},
            {name:"Huyện Thái Thụy",wards:[]},
            {name:"Huyện Tiền Hải",wards:[]},
            {name:"Huyện Vũ Thư",wards:[]}
        ]
    },
    {
        name: "Hà Nam",
        districts: [
            {name:"TP. Phủ Lý",wards:["Phường Châu Giang","Phường Hai Bà Trưng","Phường Lam Hạ","Phường Lê Hồng Phong","Phường Liêm Chính","Phường Minh Khai","Phường Quang Trung","Phường Thanh Châu","Phường Thanh Tuyền","Phường Trần Hưng Đạo"]},
            {name:"TX. Duy Tiên",wards:[]},
            {name:"Huyện Bình Lục",wards:[]},
            {name:"Huyện Kim Bảng",wards:[]},
            {name:"Huyện Lý Nhân",wards:[]},
            {name:"Huyện Thanh Liêm",wards:[]}
        ]
    },
    {
        name: "Hưng Yên",
        districts: [
            {name:"TP. Hưng Yên",wards:["Phường An Tảo","Phường Hồng Châu","Phường Hiến Nam","Phường Lam Sơn","Phường Lê Lợi","Phường Minh Khai","Phường Quang Trung"]},
            {name:"TX. Mỹ Hào",wards:[]},
            {name:"Huyện Ân Thi",wards:[]},
            {name:"Huyện Khoái Châu",wards:[]},
            {name:"Huyện Kim Động",wards:[]},
            {name:"Huyện Phù Cừ",wards:[]},
            {name:"Huyện Tiên Lữ",wards:[]},
            {name:"Huyện Văn Giang",wards:[]},
            {name:"Huyện Văn Lâm",wards:[]},
            {name:"Huyện Yên Mỹ",wards:[]}
        ]
    },
    {
        name: "Hải Dương",
        districts: [
            {name:"TP. Hải Dương",wards:["Phường Bình Hàn","Phường Cẩm Thượng","Phường Hải Tân","Phường Lê Thanh Nghị","Phường Ngọc Châu","Phường Nguyễn Trãi","Phường Nhị Châu","Phường Phạm Ngũ Lão","Phường Quang Trung","Phường Tân Bình","Phường Thanh Bình","Phường Trần Hưng Đạo","Phường Trần Phú","Phường Việt Hòa"]},
            {name:"TX. Chí Linh",wards:[]},
            {name:"TX. Kinh Môn",wards:[]},
            {name:"Huyện Bình Giang",wards:[]},
            {name:"Huyện Cẩm Giàng",wards:[]},
            {name:"Huyện Gia Lộc",wards:[]},
            {name:"Huyện Kim Thành",wards:[]},
            {name:"Huyện Nam Sách",wards:[]},
            {name:"Huyện Ninh Giang",wards:[]},
            {name:"Huyện Thanh Hà",wards:[]},
            {name:"Huyện Thanh Miện",wards:[]},
            {name:"Huyện Tứ Kỳ",wards:[]}
        ]
    },
    {
        name: "Quảng Ninh",
        districts: [
            {name:"TP. Hạ Long",wards:["Phường Bạch Đằng","Phường Bãi Cháy","Phường Cao Xanh","Phường Đại Yên","Phường Giếng Đáy","Phường Hà Khánh","Phường Hà Khẩu","Phường Hà Lầm","Phường Hà Phong","Phường Hà Trung","Phường Hà Tu","Phường Hồng Gai","Phường Hồng Hải","Phường Hồng Hà","Phường Hùng Thắng","Phường Tuần Châu","Phường Việt Hưng","Phường Yết Kiêu"]},
            {name:"TP. Cẩm Phả",wards:["Phường Cẩm Bình","Phường Cẩm Đông","Phường Cẩm Phú","Phường Cẩm Sơn","Phường Cẩm Tây","Phường Cẩm Thạch","Phường Cẩm Thịnh","Phường Cẩm Thủy","Phường Cẩm Trung","Phường Mông Dương","Phường Quang Hanh"]},
            {name:"TP. Uông Bí",wards:[]},
            {name:"TX. Đông Triều",wards:[]},
            {name:"TX. Quảng Yên",wards:[]},
            {name:"Huyện Ba Chẽ",wards:[]},
            {name:"Huyện Bình Liêu",wards:[]},
            {name:"Huyện Cô Tô",wards:[]},
            {name:"Huyện Đầm Hà",wards:[]},
            {name:"Huyện Hải Hà",wards:[]},
            {name:"Huyện Hoành Bồ",wards:[]},
            {name:"Huyện Tiên Yên",wards:[]},
            {name:"Huyện Vân Đồn",wards:[]}
        ]
    },
    {
        name: "Lạng Sơn",
        districts: [
            {name:"TP. Lạng Sơn",wards:["Phường Chi Lăng","Phường Đông Kinh","Phường Hoàng Văn Thụ","Phường Tam Thanh","Phường Vĩnh Trại"]},
            {name:"Huyện Bắc Sơn",wards:[]},
            {name:"Huyện Bình Gia",wards:[]},
            {name:"Huyện Cao Lộc",wards:[]},
            {name:"Huyện Chi Lăng",wards:[]},
            {name:"Huyện Đình Lập",wards:[]},
            {name:"Huyện Hữu Lũng",wards:[]},
            {name:"Huyện Lộc Bình",wards:[]},
            {name:"Huyện Tràng Định",wards:[]},
            {name:"Huyện Văn Lãng",wards:[]},
            {name:"Huyện Văn Quan",wards:[]}
        ]
    },
    {
        name: "Bắc Giang",
        districts: [
            {name:"TP. Bắc Giang",wards:["Phường Dĩnh Kế","Phường Đa Mai","Phường Hoàng Văn Thụ","Phường Lê Lợi","Phường Mỹ Độ","Phường Ngô Quyền","Phường Thọ Xương","Phường Trần Nguyên Hãn","Phường Xương Giang"]},
            {name:"Huyện Hiệp Hòa",wards:[]},
            {name:"Huyện Lạng Giang",wards:[]},
            {name:"Huyện Lục Nam",wards:[]},
            {name:"Huyện Lục Ngạn",wards:[]},
            {name:"Huyện Sơn Động",wards:[]},
            {name:"Huyện Tân Yên",wards:[]},
            {name:"Huyện Việt Yên",wards:[]},
            {name:"Huyện Yên Dũng",wards:[]},
            {name:"Huyện Yên Thế",wards:[]}
        ]
    },
    {
        name: "Bắc Ninh",
        districts: [
            {name:"TP. Bắc Ninh",wards:["Phường Đại Phúc","Phường Đáp Cầu","Phường Hòa Long","Phường Khắc Niệm","Phường Kim Chân","Phường Kinh Bắc","Phường Nam Sơn","Phường Ninh Xá","Phường Suối Hoa","Phường Thị Cầu","Phường Tiền An","Phường Vũ Ninh"]},
            {name:"TX. Từ Sơn",wards:["Phường Đình Bảng","Phường Đồng Kỵ","Phường Phù Khê","Phường Tân Hồng","Phường Trang Hạ","Phường Châu Khê","Phường Hương Mạc"]},
            {name:"Huyện Gia Bình",wards:[]},
            {name:"Huyện Lương Tài",wards:[]},
            {name:"Huyện Quế Võ",wards:[]},
            {name:"Huyện Thuận Thành",wards:[]},
            {name:"Huyện Tiên Du",wards:[]},
            {name:"Huyện Yên Phong",wards:[]}
        ]
    },
    {
        name: "Vĩnh Phúc",
        districts: [
            {name:"TP. Vĩnh Yên",wards:["Phường Đống Đa","Phường Hội Hợp","Phường Khai Quang","Phường Liên Bảo","Phường Ngô Quyền","Phường Tích Sơn"]},
            {name:"TP. Phúc Yên",wards:[]},
            {name:"Huyện Bình Xuyên",wards:[]},
            {name:"Huyện Lập Thạch",wards:[]},
            {name:"Huyện Sông Lô",wards:[]},
            {name:"Huyện Tam Đảo",wards:[]},
            {name:"Huyện Tam Dương",wards:[]},
            {name:"Huyện Vĩnh Tường",wards:[]},
            {name:"Huyện Yên Lạc",wards:[]}
        ]
    },
    {
        name: "Phú Thọ",
        districts: [
            {name:"TP. Việt Trì",wards:["Phường Bạch Hạc","Phường Bến Gót","Phường Dữu Lâu","Phường Gia Cẩm","Phường Minh Phương","Phường Minh Nông","Phường Nông Trang","Phường Phong Châu","Phường Thanh Miếu","Phường Tiên Cát","Phường Vân Cơ","Phường Vân Phú"]},
            {name:"TX. Phú Thọ",wards:[]},
            {name:"Huyện Cẩm Khê",wards:[]},
            {name:"Huyện Đoan Hùng",wards:[]},
            {name:"Huyện Hạ Hòa",wards:[]},
            {name:"Huyện Lâm Thao",wards:[]},
            {name:"Huyện Phù Ninh",wards:[]},
            {name:"Huyện Tam Nông",wards:[]},
            {name:"Huyện Tân Sơn",wards:[]},
            {name:"Huyện Thanh Ba",wards:[]},
            {name:"Huyện Thanh Sơn",wards:[]},
            {name:"Huyện Thanh Thủy",wards:[]},
            {name:"Huyện Yên Lập",wards:[]}
        ]
    },
    {
        name: "Tuyên Quang",
        districts: [
            {name:"TP. Tuyên Quang",wards:["Phường An Tường","Phường Hưng Thành","Phường Minh Xuân","Phường Nông Tiến","Phường Phan Thiết","Phường Tân Hà","Phường Tân Quang"]},
            {name:"Huyện Chiêm Hóa",wards:[]},
            {name:"Huyện Hàm Yên",wards:[]},
            {name:"Huyện Lâm Bình",wards:[]},
            {name:"Huyện Na Hang",wards:[]},
            {name:"Huyện Sơn Dương",wards:[]},
            {name:"Huyện Yên Sơn",wards:[]}
        ]
    },
    {
        name: "Thái Nguyên",
        districts: [
            {name:"TP. Thái Nguyên",wards:["Phường Cam Giá","Phường Đồng Quang","Phường Gia Sàng","Phường Hoàng Văn Thụ","Phường Hương Sơn","Phường Phú Xá","Phường Phan Đình Phùng","Phường Quang Trung","Phường Quang Vinh","Phường Tân Long","Phường Tân Lập","Phường Tân Thịnh","Phường Thịnh Đán","Phường Trung Thành","Phường Túc Duyên"]},
            {name:"TX. Phổ Yên",wards:[]},
            {name:"TX. Sông Công",wards:[]},
            {name:"Huyện Định Hóa",wards:[]},
            {name:"Huyện Đại Từ",wards:[]},
            {name:"Huyện Đồng Hỷ",wards:[]},
            {name:"Huyện Phú Bình",wards:[]},
            {name:"Huyện Phú Lương",wards:[]},
            {name:"Huyện Võ Nhai",wards:[]}
        ]
    },
    {
        name: "Bắc Kạn",
        districts: [
            {name:"TP. Bắc Kạn",wards:["Phường Đức Xuân","Phường Huyền Tụng","Phường Nguyễn Thị Minh Khai","Phường Phùng Chí Kiên","Phường Sông Cầu","Phường Xuất Hóa"]},
            {name:"Huyện Ba Bể",wards:[]},
            {name:"Huyện Bạch Thông",wards:[]},
            {name:"Huyện Chợ Đồn",wards:[]},
            {name:"Huyện Chợ Mới",wards:[]},
            {name:"Huyện Na Rì",wards:[]},
            {name:"Huyện Ngân Sơn",wards:[]},
            {name:"Huyện Pác Nặm",wards:[]}
        ]
    },
    {
        name: "Cao Bằng",
        districts: [
            {name:"TP. Cao Bằng",wards:["Phường Duyệt Trung","Phường Hòa Chung","Phường Hợp Giang","Phường Ngọc Xuân","Phường Sông Bằng","Phường Sông Hiến","Phường Tân Giang","Phường Thanh Trường"]},
            {name:"Huyện Bảo Lâm",wards:[]},
            {name:"Huyện Bảo Lạc",wards:[]},
            {name:"Huyện Hà Quảng",wards:[]},
            {name:"Huyện Hạ Lang",wards:[]},
            {name:"Huyện Hòa An",wards:[]},
            {name:"Huyện Nguyên Bình",wards:[]},
            {name:"Huyện Phục Hòa",wards:[]},
            {name:"Huyện Quảng Hòa",wards:[]},
            {name:"Huyện Thạch An",wards:[]},
            {name:"Huyện Thông Nông",wards:[]},
            {name:"Huyện Trà Lĩnh",wards:[]},
            {name:"Huyện Trùng Khánh",wards:[]}
        ]
    },
    {
        name: "Hà Giang",
        districts: [
            {name:"TP. Hà Giang",wards:["Phường Minh Khai","Phường Ngọc Hà","Phường Nguyễn Trãi","Phường Quang Trung","Phường Trần Phú"]},
            {name:"Huyện Bắc Mê",wards:[]},
            {name:"Huyện Bắc Quang",wards:[]},
            {name:"Huyện Đồng Văn",wards:[]},
            {name:"Huyện Hoàng Su Phì",wards:[]},
            {name:"Huyện Mèo Vạc",wards:[]},
            {name:"Huyện Quản Bạ",wards:[]},
            {name:"Huyện Quang Bình",wards:[]},
            {name:"Huyện Vị Xuyên",wards:[]},
            {name:"Huyện Xín Mần",wards:[]},
            {name:"Huyện Yên Minh",wards:[]}
        ]
    },
    {
        name: "Lào Cai",
        districts: [
            {name:"TP. Lào Cai",wards:["Phường Bắc Cường","Phường Bắc Lệnh","Phường Bình Minh","Phường Cốc Lếu","Phường Duyên Hải","Phường Kim Tân","Phường Nam Cường","Phường Phố Mới","Phường Pom Hán","Phường Thống Nhất","Phường Xuân Tăng"]},
            {name:"TX. Sa Pa",wards:[]},
            {name:"Huyện Bắc Hà",wards:[]},
            {name:"Huyện Bảo Thắng",wards:[]},
            {name:"Huyện Bảo Yên",wards:[]},
            {name:"Huyện Mường Khương",wards:[]},
            {name:"Huyện Si Ma Cai",wards:[]},
            {name:"Huyện Văn Bàn",wards:[]},
            {name:"Huyện Xi Ma Cai",wards:[]}
        ]
    },
    {
        name: "Yên Bái",
        districts: [
            {name:"TP. Yên Bái",wards:["Phường Đồng Tâm","Phường Hồng Hà","Phường Minh Tân","Phường Nguyễn Thái Học","Phường Nguyễn Phúc","Phường Yên Ninh","Phường Yên Thịnh"]},
            {name:"TX. Nghĩa Lộ",wards:[]},
            {name:"Huyện Lục Yên",wards:[]},
            {name:"Huyện Mù Cang Chải",wards:[]},
            {name:"Huyện Trạm Tấu",wards:[]},
            {name:"Huyện Trấn Yên",wards:[]},
            {name:"Huyện Văn Chấn",wards:[]},
            {name:"Huyện Văn Yên",wards:[]},
            {name:"Huyện Yên Bình",wards:[]}
        ]
    },
    {
        name: "Điện Biên",
        districts: [
            {name:"TP. Điện Biên Phủ",wards:["Phường Him Lam","Phường Mường Thanh","Phường Nam Thanh","Phường Noong Bua","Phường Tân Thanh","Phường Thanh Bình","Phường Thanh Trường"]},
            {name:"TX. Mường Lay",wards:[]},
            {name:"Huyện Điện Biên",wards:[]},
            {name:"Huyện Điện Biên Đông",wards:[]},
            {name:"Huyện Mường Ảng",wards:[]},
            {name:"Huyện Mường Chà",wards:[]},
            {name:"Huyện Mường Nhé",wards:[]},
            {name:"Huyện Nậm Pồ",wards:[]},
            {name:"Huyện Tủa Chùa",wards:[]},
            {name:"Huyện Tuần Giáo",wards:[]}
        ]
    },
    {
        name: "Lai Châu",
        districts: [
            {name:"TP. Lai Châu",wards:["Phường Đoàn Kết","Phường Đông Phong","Phường Quyết Thắng","Phường Tân Phong","Phường Than Uyên"]},
            {name:"Huyện Mường Tè",wards:[]},
            {name:"Huyện Nậm Nhùn",wards:[]},
            {name:"Huyện Phong Thổ",wards:[]},
            {name:"Huyện Sìn Hồ",wards:[]},
            {name:"Huyện Tam Đường",wards:[]},
            {name:"Huyện Tân Uyên",wards:[]},
            {name:"Huyện Than Uyên",wards:[]}
        ]
    },
    {
        name: "Sơn La",
        districts: [
            {name:"TP. Sơn La",wards:["Phường Chiềng An","Phường Chiềng Cơi","Phường Chiềng Lề","Phường Chiềng Sinh","Phường Chiềng Xôm","Phường Quyết Tâm","Phường Quyết Thắng","Phường Tô Hiệu"]},
            {name:"Huyện Bắc Yên",wards:[]},
            {name:"Huyện Mai Sơn",wards:[]},
            {name:"Huyện Mộc Châu",wards:[]},
            {name:"Huyện Mường La",wards:[]},
            {name:"Huyện Phù Yên",wards:[]},
            {name:"Huyện Quỳnh Nhai",wards:[]},
            {name:"Huyện Sốp Cộp",wards:[]},
            {name:"Huyện Thuận Châu",wards:[]},
            {name:"Huyện Vân Hồ",wards:[]},
            {name:"Huyện Yên Châu",wards:[]}
        ]
    },
    {
        name: "Hòa Bình",
        districts: [
            {name:"TP. Hòa Bình",wards:["Phường Chăm Mát","Phường Dân Chủ","Phường Đồng Tiến","Phường Hữu Nghị","Phường Kỳ Sơn","Phường Phương Lâm","Phường Tân Hòa","Phường Thái Bình","Phường Thịnh Lang","Phường Trung Minh","Phường Tý Sơn"]},
            {name:"Huyện Cao Phong",wards:[]},
            {name:"Huyện Đà Bắc",wards:[]},
            {name:"Huyện Kim Bôi",wards:[]},
            {name:"Huyện Kỳ Sơn",wards:[]},
            {name:"Huyện Lạc Sơn",wards:[]},
            {name:"Huyện Lạc Thủy",wards:[]},
            {name:"Huyện Lương Sơn",wards:[]},
            {name:"Huyện Mai Châu",wards:[]},
            {name:"Huyện Tân Lạc",wards:[]},
            {name:"Huyện Yên Thủy",wards:[]}
        ]
    }
];
