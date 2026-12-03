import mongoose from 'mongoose';

/**
 * Hàm kết nối cơ sở dữ liệu MongoDB bằng Mongoose
 * Tự động đọc biến môi trường MONGO_URI từ file .env hoặc fallback về database local
 */
export const connectDB = async () => {
    try {
        const conn = await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/shopnon', {
            autoIndex: true
        });
        console.log(`✅ MongoDB Connected: ${conn.connection.host} / Database: ${conn.connection.name}`);
        return conn;
    } catch (error) {
        console.error(`❌ Lỗi kết nối MongoDB: ${error.message}`);
        process.exit(1); // Dừng ứng dụng nếu không kết nối được database
    }
};

export default connectDB;
