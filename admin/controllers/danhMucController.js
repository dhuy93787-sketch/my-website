import Category from '../../models/danhMuc.js';

/**
 * Hiển thị danh sách tất cả các danh mục / bộ sưu tập nón trong trang quản trị
 */
export const getCategories = async (req, res) => {
    const categories = await Category.find({}).lean();
    res.render('danhMuc', {
        title: 'Châu Anh Admin — Quản Lý Danh Mục Bộ Sưu Tập',
        categories,
        activeTab: 'categories'
    });
};

/**
 * Thêm một danh mục sản phẩm mới kèm tự động tạo slug chuẩn SEO
 */
export const postAddCategory = async (req, res) => {
    try {
        const { ten_danhmuc, mo_ta } = req.body;
        // Chuyển đổi tên danh mục có dấu thành slug không dấu nối bằng dấu gạch ngang (-)
        const slug = ten_danhmuc
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');

        await Category.create({
            _id: Date.now(),
            ten_danhmuc,
            slug,
            mo_ta: mo_ta || '',
            created_at: new Date()
        });
        res.redirect('/admin/categories');
    } catch (error) {
        console.error('Lỗi khi thêm danh mục:', error);
        res.redirect('/admin/categories');
    }
};

/**
 * Xóa một danh mục sản phẩm theo ID
 */
export const deleteCategory = async (req, res) => {
    try {
        const id = req.params.id;
        await Category.deleteOne({ $or: [{ _id: isNaN(id) ? id : Number(id) }, { _id: id }] });
        res.redirect('/admin/categories');
    } catch (error) {
        console.error('Lỗi khi xóa danh mục:', error);
        res.redirect('/admin/categories');
    }
};
