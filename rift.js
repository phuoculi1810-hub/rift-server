const http = require('http');
const fs = require('fs');
const readline = require('readline');

const PORT = 3000;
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

// SERVER TỔNG ĐÀI
const server = http.createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.url === '/report' && req.method === 'POST') {
        // Nhận báo cáo từ Game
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
                    console.log(`\n[REPORT] Server: ${jobId.substring(0,8)}... | Tuoi: ${ageMinutes}m`);
                }
            } catch (e) {}
            res.end('OK');
        });
    } else if (req.url === '/next' && req.method === 'GET') {
        // Game hoi server tiep theo de nhay
        let nextId = jobQueue.shift(); 
        saveQueue();
        if (nextId) {
            console.log(`\n[DISPATCH] Da gui JobId tiep theo: ${nextId.substring(0,8)}... (Con lai: ${jobQueue.length})`);
            res.end(nextId);
        } else {
            res.end('NONE');
        }
    } else {
        res.end('Rift Brain Central is Running...');
    }
});

server.listen(PORT, () => {
    console.log(`\n==================================================`);
    console.log(`🚀 RIFT BRAIN CENTRAL - TONG DAI DIEU PHOI`);
    console.log(`📍 URL: http://localhost:${PORT}`);
    console.log(`📊 Dang quan ly: ${jobQueue.length} JobIds.`);
    console.log(`--------------------------------------------------`);
    console.log(`Lenh: /rift, /boss, /list, /clear, /reload`);
    console.log(`==================================================\n`);
});

// Giao dien Console
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: false });
rl.on('line', (line) => {
    const cmd = line.trim().toLowerCase();
    if (cmd === '/rift' || cmd === 'rift') findServers("Rift");
    else if (cmd === '/boss' || cmd === 'boss') findServers("Boss");
    else if (cmd === '/reload') {
        jobQueue = fs.readFileSync(JOBIDS_FILE, 'utf8').split('\n').map(l => l.trim()).filter(l => l !== "");
        console.log(`✅ Da nap lai ${jobQueue.length} JobIds tu file.`);
    }
    else if (cmd === '/list') {
        console.log(`\n--- DATABASE (${Object.keys(serverDb).length} servers) ---`);
        for (let id in serverDb) console.log(`- ${id.substring(0,8)}...: ${calculateCurrentAge(id)}m`);
    }
    else if (cmd === '/clear') { serverDb = {}; saveDb(); console.log("🧹 Database cleared."); }
});

function calculateCurrentAge(jobId) {
    const data = serverDb[jobId];
    if (!data) return 0;
    const now = Math.floor(Date.now() / 1000);
    return data.ageAtScan + Math.floor((now - data.timestamp) / 60);
}

function findServers(type) {
    let found = [];
    console.log(`\n🔍 DANG TIM ${type.toUpperCase()}...`);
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
            const status = s.diff > 0 ? `SAP CO (con ${s.diff}p)` : `VUA CO (${Math.abs(s.diff)}p truoc)`;
            console.log(`✅ [${s.target}] Server: ${s.jobId}`);
            console.log(`   - Tuoi: ${Math.floor(s.age/60)}h${s.age%60}m | Trang thai: ${status}`);
            console.log(`   - Join: game:GetService('TeleportService'):TeleportToPlaceInstance(13358463560, '${s.jobId}')\n`);
        });
    } else { console.log(`❌ Khong tim thay server nao gan moc ${type}.`); }
}

