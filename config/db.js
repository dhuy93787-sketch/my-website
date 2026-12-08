import mongoose from 'mongoose';
import dns from 'dns';

/**
 * Hàm kết nối cơ sở dữ liệu MongoDB bằng Mongoose
 * Tự động đọc biến môi trường MONGO_URI từ file .env và tự fallback DNS 8.8.8.8 nếu nhà mạng lỗi phân giải SRV
 */
export const connectDB = async () => {
    const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/shopnon';
    try {
        const conn = await mongoose.connect(uri, { autoIndex: true });
        console.log(`✅ MongoDB Connected: ${conn.connection.host} / Database: ${conn.connection.name}`);
        return conn;
    } catch (error) {
        if (/querySrv|ESERVFAIL|EREFUSED|ETIMEOUT/i.test(error.message || '')) {
            try {
                dns.setServers(['8.8.8.8', '1.1.1.1']);
                const conn = await mongoose.connect(uri, { autoIndex: true });
                console.log(`✅ MongoDB Connected (via Public DNS): ${conn.connection.host} / Database: ${conn.connection.name}`);
                return conn;
            } catch (retryErr) {
                console.error(`❌ Lỗi kết nối MongoDB: ${retryErr.message}`);
                process.exit(1);
            }
        }
        console.error(`❌ Lỗi kết nối MongoDB: ${error.message}`);
        process.exit(1);
    }
};

export default connectDB;
