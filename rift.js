const http = require('http');
const fs = require('fs');
const readline = require('readline');

// 🌐 Đổi PORT động để tương thích hoàn toàn với Render, tránh lỗi nghẽn request
const PORT = process.env.PORT || 3000;
const DB_FILE = 'rift_database.json';
const JOBIDS_FILE = 'jobids.txt';

// Khởi tạo Database Server Age
let serverDb = {};
if (fs.existsSync(DB_FILE)) {
    try { serverDb = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch (e) { serverDb = {}; }
}

// Khởi tạo Danh sách JobId để nhảy (Queue)
let jobQueue = [];
if (fs.existsSync(JOBIDS_FILE)) {
    jobQueue = fs.readFileSync(JOBIDS_FILE, 'utf8').split('\n').map(l => l.trim()).filter(l => l !== "");
}

function saveDb() {
    fs.writeFileSync(DB_FILE, JSON.stringify(serverDb, null, 2));
}

function saveQueue() {
    fs.writeFileSync(JOBIDS_FILE, jobQueue.join('\n'));
}

// SERVER TỔNG ĐÀI ĐIỀU PHỐI
const server = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        res.writeHead(200);
        res.end();
        return;
    }

    // Nhận báo cáo tuổi server từ các acc clone gửi về
    if (req.url === '/report' && req.method === 'POST') {
        let body = '';
        req.on('data', chunk => { body += chunk.toString(); });
        req.on('end', () => {
            try {
                const data = JSON.parse(body);
                const { jobId, ageMinutes } = data;
                if (jobId) {
                    serverDb[jobId] = {
                        ageAtScan: ageMinutes,
                        timestamp: Math.floor(Date.now() / 1000)
                    };
                    saveDb();
                    console.log(`[REPORT] Quét thành công: ${jobId.substring(0,8)}... | Tuổi gốc: ${ageMinutes}m`);
                }
            } catch (e) {}
            res.end('OK');
        });

    // Cấp phát phòng tiếp theo và XOÁ KHỎI HÀNG ĐỢI (Đúng ý ông)
    } else if (req.url === '/next' && req.method === 'GET') {
        let nextId = jobQueue.shift(); // 🎯 Bốc ra và xóa vĩnh viễn khỏi list chờ quét
        saveQueue();
        
        if (nextId) {
            console.log(`[DISPATCH] Đã giao việc JobId: ${nextId.substring(0,8)}... (Còn lại trong list chờ: ${jobQueue.length})`);
            res.end(nextId);
        } else {
            console.log(`[ALERT] Đã quét sạch sành sanh toàn bộ danh sách phòng!`);
            res.end('NONE'); // Hết phòng để quét
        }

    // 📱 CỔNG TRUY CẬP XEM KẾT QUẢ QUÉT BẰNG ĐIỆN THOẠI
    } else if (req.url === '/get-rift' && req.method === 'GET') {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end(getServersList('Rift'));

    } else if (req.url === '/get-boss' && req.method === 'GET') {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end(getServersList('Boss'));

    } else if (req.url === '/get-list' && req.method === 'GET') {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        let output = `--- DANH SÁCH TOÀN BỘ SERVER ĐÃ QUÉT ĐƯỢC (${Object.keys(serverDb).length} phòng) ---\n\n`;
        for (let id in serverDb) {
            output += `- Mã phòng: ${id} | Tuổi hiện tại: ${calculateCurrentAge(id)} phút\n`;
        }
        res.end(output);

    } else {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end(`Tổng đài Scanner đang chạy...\nCòn lại: ${jobQueue.length} phòng chưa quét.\nĐã lưu trữ: ${Object.keys(serverDb).length} dữ liệu phòng.`);
    }
});

server.listen(PORT, () => {
    console.log(`\n==================================================`);
    console.log(`🚀 RIFT SCANNER CENTRAL RUNNING ON PORT: ${PORT}`);
    console.log(`📊 Đang có sẵn: ${jobQueue.length} phòng chờ các acc clone đến bốc.`);
    console.log(`==================================================\n`);
});

// Giữ lại CLI để ông dùng dưới máy tính cá nhân nếu cần
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: false });
rl.on('line', (line) => {
    const cmd = line.trim().toLowerCase();
    if (cmd === '/rift' || cmd === 'rift') console.log(getServersList("Rift"));
    else if (cmd === '/boss' || cmd === 'boss') console.log(getServersList("Boss"));
    else if (cmd === '/reload') {
        jobQueue = fs.readFileSync(JOBIDS_FILE, 'utf8').split('\n').map(l => l.trim()).filter(l => l !== "");
        console.log(`✅ Đã nạp lại ${jobQueue.length} JobIds mới vào danh sách chờ.`);
    }
});

function calculateCurrentAge(jobId) {
    const data = serverDb[jobId];
    if (!data) return 0;
    const now = Math.floor(Date.now() / 1000);
    return data.ageAtScan + Math.floor((now - data.timestamp) / 60);
}

function getServersList(type) {
    let found = [];
    let output = `=== KẾT QUẢ PHÂN TÍCH THỜI GIAN ${type.toUpperCase()} ===\n\n`;
    
    for (let jobId in serverDb) {
        const age = calculateCurrentAge(jobId);
        let diff = 0;
        let target = "";

        if (type === "Rift") {
            const cycle = Math.round(age / 90);
            if (cycle === 0) continue;
            diff = (cycle * 90) - age;
            target = (cycle * 90) / 60 + "h00";
        } else {
            const h = Math.floor(age / 60);
            const m = age % 60;
            if (h % 2 === 0) diff = (60 - m) + 55;
            else diff = 55 - m;
            target = "Boss";
        }

        if (diff >= -15 && diff <= 15) found.push({ jobId, age, diff, target });
    }

    if (found.length > 0) {
        found.sort((a, b) => Math.abs(a.diff) - Math.abs(b.diff));
        found.forEach(s => {
            const status = s.diff > 0 ? `SẮP CÓ (còn ${s.diff} phút nữa)` : `VỪA RA MẤT (${Math.abs(s.diff)} phút trước)`;
            output += `✅ [Mốc ra: ${s.target}] Server ID: ${s.jobId}\n`;
            output += `   - Tuổi hiện tại của server này: ${Math.floor(s.age/60)}h${s.age%60}m\n`;
            output += `   - Tình trạng: ${status}\n`;
            output += `   - Lệnh vào thẳng phòng: game:GetService('TeleportService'):TeleportToPlaceInstance(13358463560, '${s.jobId}')\n\n`;
        });
    } else {
        output += `❌ Hiện tại không có server nào đã quét trùng với mốc xuất hiện ${type}.\n`;
    }
    return output;
}
