const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PROJECT_ROOT = path.resolve(__dirname, '..');
const MATERIALS_DIR = path.join(PROJECT_ROOT, 'public', 'images', 'Thumbnail_Image', 'materials');
const OUTPUT_FILE = path.join(PROJECT_ROOT, 'src', 'data', 'generatedMaterials.js');

const LX_NAMES_FILE = path.join(PROJECT_ROOT, 'src', 'data', 'lx_names.json');
let lxNamesMap = {};
if (fs.existsSync(LX_NAMES_FILE)) {
    lxNamesMap = JSON.parse(fs.readFileSync(LX_NAMES_FILE, 'utf-8'));
}

function getMd5StorageKey(absPath) {
    const relPath = path.relative(MATERIALS_DIR, absPath).replace(/\\/g, '/');
    const hash = crypto.createHash('md5').update(relPath, 'utf8').digest('hex');
    const ext = path.extname(absPath).toLowerCase();
    return hash + ext;
}

// Helper to extract a readable brand name from folder
function extractBrand(folderName, category) {
    if (category === '러버타일' && folderName === '현대') return '아이바닥';
    if (folderName.includes('KCC')) return 'KCC';
    if (folderName.toLowerCase().includes('dongshin')) return '동신';
    if (folderName.toLowerCase().includes('yousung')) return '유성';
    if (folderName.includes('LX') && category === '벽지') return 'LX';
    if (folderName.includes('LX')) return 'LX';
    if (folderName.includes('구정')) return '구정';
    if (folderName.includes('동화')) return '동화';
    if (folderName.includes('이건')) return '이건';
    if (folderName.includes('개나리')) return '개나리';
    if (folderName.includes('서울')) return '서울';
    if (folderName.includes('신한')) return '신한';
    if (folderName.includes('제일')) return '제일';
    if (folderName.includes('스완')) return '스완';
    if (folderName.includes('아반')) return '아반';
    if (folderName.toLowerCase().includes('noksu')) return '녹수';
    if (folderName.includes('디아이디') || folderName.toLowerCase().includes('did')) return '디아이디';
    if (folderName.toLowerCase().includes('jaeyoung') || folderName.includes('재영')) return '재영';
    return folderName;
}

// Pricing & Spec Rules Engine
function applyRules(category, brand, line, fileName, nameOnly, id, code, brandFolder) {
    let price = 0;
    let sizeLabel = "";
    let packing = "";
    let thickness = "";
    let type = "";
    let materialType = "";
    let division = "";
    let overrideName = null;
    let overrideLine = null;

    // Regex helpers for code
    const uCode = code.toUpperCase();

    switch (category) {
        case '데코타일':
            if (brand === '동신') {
                if (line.includes('차음') || brandFolder.includes('차음')) {
                    type = "ds_sound";
                    materialType = "동신 차음바닥재";
                    price = 55000;
                    thickness = "4.5T";
                    if (line.includes('우드') || uCode.match(/^W/)) {
                        sizeLabel = "250x1050mm";
                        packing = "12pcs / Box (3.15㎡)";
                    } else if (line.includes('600각') || line.includes('사각') || uCode.match(/^S/)) {
                        sizeLabel = "600x600mm";
                        packing = "9pcs / Box (3.24㎡)";
                    } else {
                        sizeLabel = "600x600mm / 250x1050mm";
                        packing = "박스단위 (차음재)";
                    }
                } else if (line.includes('OA') || uCode.startsWith("OA")) {
                    sizeLabel = "500x500mm";
                    packing = "13pcs / Box (3.25㎡)";
                    type = "ds_oa";
                    materialType = "동신 OA타일";
                    thickness = "5.0T";
                    price = 55000;
                } else if (line.includes('동신아트타일') || line.includes('아트타일')) {
                    sizeLabel = "457.2x457.2mm";
                    packing = "16pcs / Box (3.34㎡)";
                    type = "ds_450";
                    materialType = "동신 아트타일";
                    thickness = "3.0T";
                    price = 24000;
                } else if (uCode.startsWith("AH")) {
                    // AH = Art House
                    sizeLabel = uCode.includes("61") ? "600x600mm" : "450x450mm / 180x920mm";
                    packing = "박스단위";
                    type = "ds_house";
                    materialType = "동신 하우스";
                    price = 36000;
                } else if (uCode.startsWith("AS") && (uCode.includes("61") || uCode.includes("81") || uCode.match(/AS[_\s-]?6/))) {
                    // AS 600각
                    sizeLabel = "600x600mm";
                    packing = "9pcs / 3.24㎡";
                    type = "ds_600";
                    materialType = "동신 600각";
                    price = 25000;
                } else if (uCode.startsWith("AS")) {
                    // AS 450각
                    sizeLabel = "457.2x457.2mm";
                    packing = "16pcs / 3.34㎡";
                    type = "ds_450";
                    materialType = "동신 450각";
                    price = 24000;
                } else {
                    // Wood (AW, AB, etc.)
                    sizeLabel = "180x920mm";
                    packing = "20pcs / 3.31㎡";
                    type = "ds_wood";
                    materialType = "동신 우드";
                    price = 24000;
                }
            } else if (brand === 'KCC') {
                if (uCode.endsWith("M") || uCode.includes("600")) {
                    price = 26000;
                    sizeLabel = "600x600mm";
                    packing = "9pcs / 3.24㎡";
                    type = "600";
                } else if (uCode.endsWith("P") || uCode.includes("450") || (!uCode.startsWith("TW") && uCode !== "TS5508")) {
                    price = 25000;
                    sizeLabel = "457.2x457.2mm"; // Usually P is 450
                    packing = "16pcs / 3.34㎡";
                    type = "450";
                } else if (uCode.startsWith("TW") || uCode.toLowerCase().includes("wood")) {
                    price = 25000;
                    sizeLabel = "184x950mm";
                    packing = "19pcs / 3.32㎡";
                    type = "wood";
                }
            } else if (brand === '유성') {
                thickness = "3.0mm";
                price = 21500; // 3T Default
                if (line.includes('2T') || line.includes('2.0') || (brandFolder && brandFolder.includes('2T'))) {
                    price = 29000;
                    thickness = "2.0mm";
                } else if (line.includes('보니타') || (brandFolder && brandFolder.includes('보니타'))) {
                    price = 24000;
                } else if (line.includes('골드') || (brandFolder && brandFolder.includes('골드'))) {
                    price = 26000;
                }
                const uName = nameOnly.toUpperCase();
                if (uName.startsWith('FWM') || uName.includes('WOOD') || (line.includes('우드') && !line.includes('600'))) {
                    sizeLabel = "180mm(W) x 920mm(L) x 3.0(T)";
                    packing = "20pcs/box (3.31㎡)";
                    type = "wood";
                } else if (uName.startsWith('FSM') || line.includes('600각') || line.includes('600')) {
                    sizeLabel = "600mm(W) x 600mm(L) x 3.0(T)";
                    packing = "9 pcs/box (3.24㎡)";
                    type = "600";
                }
            } else if (brand === 'LX') {
                // Determine prices based on lines or codes
                if (line.includes('프레스티지')) {
                    price = 36000;
                    thickness = "5.0T";
                    if (uCode.startsWith("PTW")) { sizeLabel = "228.6x1523mm"; packing = "6pcs / 2.09㎡"; }
                    else if (uCode.startsWith("PTT8")) { sizeLabel = "457.2x914.4mm"; packing = "5pcs / 2.09㎡"; }
                    else { sizeLabel = "600x600mm"; packing = "5pcs / 1.80㎡"; }
                } else if (line.includes('에코노플러스')) {
                    price = 35000;
                    thickness = "3.0T";
                } else if (line.includes('보타닉')) {
                    price = 35000;
                    thickness = "3.0T";
                    if (uCode.startsWith("DBW")) {
                        sizeLabel = "180x920mm";
                        packing = "20pcs / 3.31㎡";
                        type = "wood";
                    } else if (uCode.startsWith("DBT")) {
                        const numMatch = uCode.match(/\d+/);
                        const num = numMatch ? parseInt(numMatch[0], 10) : 0;
                        if (num >= 3080) {
                            sizeLabel = "600x600mm";
                            packing = "9pcs / 3.24㎡";
                            type = "600";
                        } else {
                            sizeLabel = "450x450mm";
                            packing = "16pcs / 3.24㎡";
                            type = "450";
                        }
                    }
                } else if (line.includes('데코레이')) {
                    price = 0; // Unknown
                    thickness = "3.0T";
                } else if (line.includes('하우스스타일') || (brandFolder && brandFolder.includes('하우스스타일'))) {
                    thickness = "3.0T";
                    price = 44000;
                    if (uCode.startsWith("ZOT")) {
                        sizeLabel = "600x600mm";
                        packing = "9pcs / 3.24㎡";
                        division = "스톤"; 
                        type = "600";
                    } else if (uCode.startsWith("ZOW")) {
                        sizeLabel = "150x1200mm";
                        packing = "18pcs / 3.24㎡";
                        division = "우드";
                        type = "wood";
                    }
                } else if (line.includes('하우스') || (brandFolder && brandFolder.includes('하우스'))) {
                    // This acts as a fallback for '하우스' that isn't '하우스스타일'
                    // Since '하우스스타일' is matched above, this will only hit for '하우스'
                    thickness = "3.0T";
                    price = 40000;
                    if (uCode.startsWith("HOT")) {
                        sizeLabel = "600x600mm";
                        packing = "9pcs / 3.24㎡";
                        division = "스톤"; 
                        type = "600";
                    } else if (uCode.startsWith("HOW")) {
                        sizeLabel = "150x920mm";
                        packing = "24pcs / 3.31㎡";
                        division = "우드";
                        type = "wood";
                    }
                } else if (line.includes('디럭스')) {
                    price = 23500;
                    thickness = "2.0T / 3.0T";
                    sizeLabel = "300x300mm / 450x450mm";
                    packing = "2.0T: 55pcs(4.96㎡) / 3.0T: 37pcs(3.33㎡), 16pcs(3.24㎡)";
                    type = "deluxe";
                }
            } else if (brand === '대진') {
                thickness = "3.0T";
                if (uCode.startsWith("DOA")) {
                    sizeLabel = "500x500mm";
                    packing = "10pcs / 2.5㎡";
                    thickness = "5.0T";
                    type = "500";
                } else if (uCode.startsWith("DW") || uCode.match(/^HOU00[0-2]/)) {
                    sizeLabel = "187x935mm";
                    packing = "19pcs / 3.32㎡";
                    type = "wood";
                    price = uCode.startsWith("HOU") ? 37000 : 25000;
                } else if (uCode.match(/^HOU003[5-8]/)) {
                    sizeLabel = "314x625mm";
                    packing = "17pcs / 3.3㎡";
                    type = "rectangle";
                    price = 37000;
                } else if (uCode.startsWith("HOU")) {
                    sizeLabel = "470x470mm";
                    packing = "15pcs / 3.31㎡";
                    type = "470";
                    price = 37000;
                } else if (uCode.match(/^(DT|DM|DC)6[67]/)) {
                    sizeLabel = "600x600mm";
                    packing = "9pcs / 3.24㎡";
                    type = "600";
                    price = 27000;
                } else {
                    sizeLabel = "470x470mm";
                    packing = "15pcs / 3.31㎡";
                    type = "470";
                    price = 25000;
                }
            } else if (brand === '재영') {
                thickness = "3.0T";
                if (line.includes('차음') || (brandFolder && brandFolder.includes('차음'))) {
                    thickness = "4.0T";
                    if (line.includes('457.2각') || line.includes('사각') || line.includes('450')) {
                        sizeLabel = "457.2x457.2mm";
                        packing = "16pcs / Box (3.34㎡)";
                        type = "450";
                    } else if (line.includes('우드')) {
                        sizeLabel = "180x920mm";
                        packing = "20pcs / Box (3.312㎡)";
                        type = "wood";
                    }
                } else if (line.includes('600각')) {
                    sizeLabel = "600x600mm";
                    packing = "9pcs / Box (3.24㎡)";
                    type = "600";
                } else if (line.includes('세미와일드') || line.includes('사각') || line.includes('카펫')) {
                    sizeLabel = "457.2x457.2mm";
                    packing = "16pcs / Box (3.34㎡)";
                    type = "450";
                    if (line.includes('2T') || line.includes('2.0') || fileName.includes('2T') || fileName.includes('2.0') || (brandFolder && brandFolder.includes('2T'))) {
                        thickness = "2.0T";
                    }
                } else if (line.includes('홈우드')) {
                    sizeLabel = "180x920mm";
                    packing = "20pcs / Box (3.312㎡)";
                    thickness = "4.0T";
                    type = "wood";
                } else if (line.includes('우드') || (brandFolder && brandFolder.includes('우드'))) {
                    sizeLabel = "180x920mm";
                    packing = "20pcs / Box (3.312㎡)";
                    type = "wood";
                    if (line.includes('2T') || line.includes('2.0') || fileName.includes('2T') || fileName.includes('2.0') || (brandFolder && brandFolder.includes('2T'))) {
                        thickness = "2.0T";
                    }
                }
            } else if (brand === '녹수') {
                if (line.includes('프라임') || line.includes('1000') || line.includes('1500')) {
                    price = 25500;
                    if (line.includes('우드') || uCode.startsWith("NPW")) {
                        sizeLabel = "184x950mm";
                        packing = "19pcs/Box (3.32m²)";
                        thickness = "3.0T";
                        type = "wood";
                    } else if (line.includes('450각')) {
                        sizeLabel = "457.2x457.2mm";
                        packing = "16pcs/Box (3.34m²)";
                        thickness = "3.0T";
                        type = "450";
                    } else if (line.includes('600각')) {
                        sizeLabel = "600x600mm";
                        packing = "9pcs/Box (3.24m²)";
                        thickness = "3.0T";
                        type = "600";
                    }
                } else if (line.includes('세타그립')) {
                    if (line.includes('450각')) {
                        sizeLabel = "457.2x457.2mm";
                        packing = "14pcs/Box (2.93m²)";
                        thickness = "3.5T";
                        type = "450";
                    } else if (line.includes('우드')) {
                        sizeLabel = "152.4x1219.2mm";
                        packing = "16pcs/Box (2.97m²)";
                        thickness = "3.5T";
                        type = "wood";
                    }
                } else if (line.includes('오키드3000') || line.includes('3000')) {
                    price = 35000;
                    if (line.includes('우드450')) {
                        sizeLabel = "457.2x914.4mm";
                        packing = "8pcs/Box (3.34m²)";
                        thickness = "3.0T";
                        type = "wood";
                    } else if (line.includes('우드1200')) {
                        sizeLabel = "180x1200mm";
                        packing = "15pcs/Box (3.24m²)";
                        thickness = "3.0T";
                        type = "wood";
                    } else if (line.includes('우드150') || line.includes('프리미엄_우드')) {
                        sizeLabel = "152.4x914.4mm";
                        packing = "24pcs/Box (3.34m²)";
                        thickness = "3.0T";
                        type = "wood";
                    } else if (line.includes('우드') || uCode.startsWith("NOW")) {
                        sizeLabel = "186x940mm";
                        packing = "18pcs/Box (3.15m²)";
                        thickness = "3.0T";
                        type = "wood";
                    } else if (line.includes('900각')) {
                        sizeLabel = "914.4x914.4mm";
                        packing = "6pcs/Box (5.02m²)";
                        thickness = "3.0T";
                        type = "900";
                    } else if (line.includes('프리미엄_600각')) {
                        sizeLabel = "609.6x609.6mm";
                        packing = "9pcs/Box (3.34m²)";
                        thickness = "3.0T";
                        type = "600";
                    } else if (line.includes('600각')) {
                        sizeLabel = "600x600mm";
                        packing = "9pcs/Box (3.24m²)";
                        thickness = "3.0T";
                        type = "600";
                    } else if (line.includes('프리미엄_450각')) {
                        sizeLabel = "457.2x457.2mm";
                        packing = "16pcs/Box (3.34m²)";
                        thickness = "3.0T";
                        type = "450";
                    } else if (line.includes('450각')) {
                        sizeLabel = "457.2x457.2mm";
                        packing = "15pcs/Box (3.14m²)";
                        thickness = "3.0T";
                        type = "450";
                    }
                } else if (line.includes('에코홈2000') || line.includes('2000')) {
                    price = 35000;
                    if (line.includes('우드') || uCode.startsWith("NEW")) {
                        sizeLabel = "180x920mm";
                        packing = "19pcs/Box (3.15m²)";
                        thickness = "3.0T";
                        type = "wood";
                    } else if (line.includes('600각')) {
                        sizeLabel = "600x600mm";
                        packing = "9pcs/Box (3.24m²)";
                        thickness = "3.0T";
                        type = "600";
                    }
                }
            } else if (brand === '현대') {
                if (line.includes('골드타일')) {
                    thickness = "3.0T"; // General default for Gold Tile

                    if (line.includes('골드타일클래식')) {
                        price = 33000;
                        const code600 = ['7401', '7403', '7451', '7452', '7471', '7473', '7495', '7497', '7505', '7506', '7507', '7511', '7512', '7513', '7514', '7521', '7522', '7523', '7524', '7531', '7532', '7533', '7534', '7541', '7542', '7543', '7544', '7551', '7552', '7553', '7554', '9731', '9732', '9733', '9734', '9824'];
                        const code500 = ['7406', '7461', '7462', '9709', '9712', '9827', '9846', '9847', '9843'];
                        const codeWood = ['3521', '3522', '3532', '4901', '4902', '4974', '4975', '4982'];

                        if (code600.some(c => uCode.includes(c))) {
                            sizeLabel = "600x600mm";
                            packing = "9pcs / Box (3.24㎡)";
                            type = "600";
                        } else if (code500.some(c => uCode.includes(c))) {
                            sizeLabel = "500x500mm";
                            packing = "13pcs / Box (3.25㎡)";
                            type = "500";
                        } else if (codeWood.some(c => uCode.includes(c))) {
                            sizeLabel = "186x940mm";
                            packing = "19pcs / Box (3.32㎡)";
                            type = "wood";
                        }
                    } else if (line.includes('골드타일마스터')) {
                        price = 25000;
                        const master600 = ['MTS6141', 'MTS6142', 'MTS6143', 'MTS6144', 'MTS6151', 'MTS6152', 'MTS6153', 'MTS6154', 'MTS6161', 'MTS6162', 'MTS6163', 'MTS6164', 'MTS6111', 'MTS6112', 'MTS6131', 'MTS6132'];
                        const master450 = ['MTS4415', 'MTS4417', 'MTS4421', 'MTS4422', 'MTS4425', 'MTS4433', 'MTS4434', 'MTS4435', 'MTS5522', 'MTS5523', 'MTS5524', 'MTS6011', 'MTS6012', 'MTS6013', 'MTS6021', 'MTS6022', 'MTS6023', 'MTS6024', 'MTS6025', 'MTS6026', 'MTS6031', 'MTS6032', 'MTS6033', 'MTS6051', 'MTS6053', 'MTS6062', 'MTS6063'];
                        const masterWood = ['MTW3011', 'MTW3012', 'MTW3021', 'MTW3024', 'MTW4463', 'MTW4464', 'MTW4481', 'MTW4486', 'MTW4487', 'MTW4488'];

                        if (master600.some(c => uCode.includes(c))) {
                            sizeLabel = "600x600mm";
                            packing = "9Pcs / Box (3.24㎡)";
                            type = "600";
                        } else if (master450.some(c => uCode.includes(c))) {
                            sizeLabel = "450x450mm";
                            packing = "16Pcs / Box (3.24㎡)";
                            type = "450";
                        } else if (masterWood.some(c => uCode.includes(c))) {
                            sizeLabel = "186x940mm";
                            packing = "19Pcs / Box (3.32㎡)";
                            type = "wood";
                        }
                    }
                } else if (line.includes('디럭스')) {
                    let overrideName = `디럭스 타일 ${code}`;
                    if (line.includes('2T') || line.includes('2.0') || (brandFolder && brandFolder.includes('2T')) || fileName.includes('2T') || fileName.includes('2.0')) {
                        price = 26000;
                    } else if (line.includes('3T') || line.includes('3.0') || (brandFolder && brandFolder.includes('3T')) || fileName.includes('3T') || fileName.includes('3.0')) {
                        price = 20000;
                    } else {
                        price = "2T: 26,000 / 3T: 20,000";
                    }

                    if (line.includes('BASIC')) {
                        thickness = "2.0T / 3.0T";
                        sizeLabel = "300x300mm / 450x450mm";
                        packing = "두께 및 사이즈별 상이";
                    } else if (line.includes('REGENT') || line.includes('DELUXE_GOLD') || line.includes('CONDUCTIVE')) {
                        thickness = "3.0T";
                        sizeLabel = "450x450mm";
                        packing = "16pcs / Box (3.24㎡)";
                    } else {
                        thickness = "3.0T";
                    }
                    return { price, sizeLabel, packing, thickness, type, materialType, brand, division, overrideName };
                }
            } else if (brand === '베스트타일' || line.includes('베스트') || (brandFolder && brandFolder.includes('베스트'))) {
                price = 23500;
            }
            break;

        case '장판':
            if (brand.includes('LX') || (brandFolder && brandFolder.includes('LX'))) {
                // Parse thickness from brandFolder or line
                const thicknessSource = brandFolder || line;
                
                if (thicknessSource.includes('뉴청맥')) {
                    price = 12000;
                    sizeLabel = "1.8mm(T) x 1,830mm(W)";
                    packing = "35m / Roll";
                } else if (thicknessSource.includes('은행목')) {
                    price = 18000;
                    sizeLabel = "2.0mm(T) x 1,830mm(W)";
                    packing = "30m / Roll";
                } else if (thicknessSource.includes('지아자연애')) {
                    price = 23000;
                    sizeLabel = "2.2mm(T) x 1,830mm(W)";
                    packing = "30m / Roll";
                } else if (thicknessSource.includes('지아사랑애') && thicknessSource.includes('3.2')) {
                    price = 38000;
                    sizeLabel = "3.2mm(T) x 1,830mm(W)";
                    packing = "23m / Roll";
                } else if (thicknessSource.includes('지아사랑애') && thicknessSource.includes('2.7')) {
                    price = 34000;
                    sizeLabel = "2.7mm(T) x 1,830mm(W)";
                    packing = "25m / Roll";
                } else if (thicknessSource.includes('지아소리잠')) {
                    price = 47000;
                    sizeLabel = "4.5mm(T) x 1,830mm(W)";
                    packing = "20m / 롤";
                } else if (thicknessSource.includes('엑스컴포트')) {
                    price = 53000;
                    sizeLabel = "5.0mm(T) x 1,830mm(W)";
                    packing = "20m / Roll";
                }
                let tMatch = thicknessSource.match(/(\d\.\d)T/i);
                thickness = tMatch ? tMatch[0].toUpperCase() : "1.8T";
                brand = 'LX하우시스';
                let lineName = thicknessSource.replace('LX하우시스_', '').replace('LX_', '').split('_')[0] || thicknessSource.replace('LX하우시스_', '').replace('LX_', '').replace(/_\d\.\dT/i, '');
                overrideLine = lineName;
                if (!sizeLabel) sizeLabel = "1.83m x 롤단위";
                if (!packing) packing = "m 단위 절단 판매";

                if (lxNamesMap && lxNamesMap[code]) {
                    overrideName = lxNamesMap[code];
                }
            }
            break;

        case '마루': {
            const parts = line.split('_').map(p => p.trim());
            const subCategory = parts[0] || ""; // e.g. 강마루, 오브 월, 원목마루, 천연마루, 타일마루, 프리미엄 강마루

            if (brand === '동화') {
                overrideLine = subCategory;
                division = '진 오리진';
                materialType = "진 오리진";
                thickness = "7.5T";
                sizeLabel = "190x1615mm";
                packing = "1박스 (1.84 m²)";
            } else if (brand === '구정') {
                const cleanLine = line.replace(/_$/, '');
                overrideLine = subCategory;

                if (cleanLine.includes('구정강')) {
                    division = '구정강';
                    thickness = '7.5T';
                    if (fileName.includes('패턴') || cleanLine.includes('패턴마루')) {
                        sizeLabel = '94x987mm';
                        packing = '박스단위 (패턴)';
                    } else {
                        sizeLabel = '94x800mm';
                        packing = '1박스 (44pcs / 3.31㎡)';
                    }
                } else if (cleanLine.includes('그랜드 텍스쳐')) {
                    division = '그랜드 텍스쳐';
                    thickness = '7.5T';
                    sizeLabel = '165x1200mm';
                    packing = '1박스 (10pcs / 1.98㎡)';
                } else if (cleanLine.includes('모던강')) {
                    division = '모던강';
                    thickness = '6.5T';
                    sizeLabel = '115x800mm';
                    packing = '36pcs / Box (3.31㎡)';
                } else if (cleanLine.includes('블론테')) {
                    division = '블론테';
                    thickness = '8.7T';
                    sizeLabel = '230x2420mm';
                    packing = '5pcs / Box (2.78㎡)';
                } else if (cleanLine.includes('ROYAL')) {
                    division = '프리미엄 텍스쳐(ROYAL)';
                    thickness = '7.5T';
                    sizeLabel = '115x800mm';
                    packing = '박스단위';
                } else if (cleanLine.includes('WIDE')) {
                    division = '프리미엄 텍스쳐(WIDE)';
                    thickness = '7.5T';
                    sizeLabel = '125x1200mm';
                    packing = '박스단위';
                } else if (cleanLine.includes('프리미엄 텍스쳐')) {
                    division = '프리미엄 텍스쳐';
                    thickness = '7.5T';
                    sizeLabel = '115x800mm / 125x1200mm';
                    packing = '박스단위';
                } else if (cleanLine.includes('오브 월') || cleanLine.includes('오브월')) {
                    division = '오브 월';
                    thickness = '9T';
                    sizeLabel = '590x2440mm / 1194x2440mm';
                    packing = '박스단위';
                } else if (cleanLine.includes('노블레스')) {
                    division = '노블레스';
                    thickness = '14T';
                    sizeLabel = '190x1900mm';
                    packing = '4pcs / Box (1.44㎡)';
                } else if (cleanLine.includes('피안테')) {
                    division = '피안테';
                    thickness = '15T';
                    sizeLabel = '242x2350mm';
                    packing = '박스단위';
                } else if (cleanLine.includes('헤리티지')) {
                    division = '헤리티지';
                    thickness = '10.5T';
                    sizeLabel = '190x1900mm';
                    packing = '6pcs / Box (2.166㎡)';
                } else if (cleanLine.includes('브러쉬')) {
                    division = '브러쉬골드';
                    thickness = '7.5T';
                    sizeLabel = '115x900mm';
                    packing = '박스단위';
                } else if (cleanLine.includes('프레스티지')) {
                    division = '프레스티지';
                    thickness = '8.7T';
                    sizeLabel = '142x1200mm';
                    packing = '박스단위';
                } else if (cleanLine.includes('마뷸러스 듀스')) {
                    division = '마뷸러스 듀스';
                    thickness = '8.7T';
                    sizeLabel = '597x1210mm';
                    packing = '8pcs / Box (5.78㎡)';
                } else if (cleanLine.includes('마뷸러스 리브')) {
                    division = '마뷸러스 리브';
                    thickness = '7.7T';
                    sizeLabel = '393x797mm';
                    packing = '10pcs / Box (3.13㎡)';
                } else if (cleanLine.includes('마뷸러스 뮤즈')) {
                    division = '마뷸러스 뮤즈';
                    thickness = '8.7T';
                    sizeLabel = '393x1200mm';
                    packing = '6pcs / Box (2.83㎡)';
                } else if (cleanLine.includes('마뷸러스 엘')) {
                    division = '마뷸러스 엘';
                    thickness = '8.7T';
                    sizeLabel = '900x900mm';
                    packing = '4pcs / Box (3.24㎡)';
                } else if (cleanLine.includes('마뷸러스 젠')) {
                    division = '마뷸러스 젠';
                    thickness = '8.7T';
                    sizeLabel = '597x597mm';
                    packing = '9pcs / Box (3.2㎡)';
                } else {
                    division = parts[parts.length - 1] || '기타';
                    thickness = '7.5T';
                    sizeLabel = '규격별 상이';
                    packing = '박스단위';
                }
            } else if (brand === '이건') {
                const cleanLine = line.replace(/_$/, '');
                overrideLine = subCategory;

                if (cleanLine.includes('라르고 솔레 150')) {
                    division = '라르고 솔레 150 T4';
                    thickness = '11.5T(1.2)';
                    sizeLabel = '150x1200mm';
                    packing = '박스단위';
                } else if (cleanLine.includes('라르고 솔레 190 T1')) {
                    division = '라르고 솔레 190 T1';
                    thickness = '11.5T(1.2)';
                    sizeLabel = '190x1900mm';
                    packing = '박스단위';
                } else if (cleanLine.includes('라르고 솔레 190 T3')) {
                    division = '라르고 솔레 190 T3';
                    thickness = '14T(3)';
                    sizeLabel = '190x1900mm';
                    packing = '박스단위';
                } else if (cleanLine.includes('세라베이직') || cleanLine.includes('세라 베이직')) {
                    division = '세라 베이직';
                    thickness = '6.2T';
                    sizeLabel = '115x800mm';
                    packing = '박스단위';
                } else if (cleanLine.includes('세라블랜딩') || cleanLine.includes('세라 블렌딩')) {
                    division = '세라 블렌딩';
                    thickness = '7.5T';
                    sizeLabel = '115x800mm';
                    packing = '박스단위';
                } else if (cleanLine.includes('세라 플렉스 143') || cleanLine.includes('세라플렉스 143')) {
                    division = '세라 플렉스 143';
                    thickness = '7.5T';
                    sizeLabel = '143x1200mm';
                    packing = '박스단위';
                } else if (cleanLine.includes('세라 플렉스S') || cleanLine.includes('세라플렉스S') || cleanLine.includes('세라플렉스 S') || cleanLine.includes('세라 플렉스 s') || cleanLine.includes('세라플렉스s')) {
                    division = '세라 플렉스S';
                    thickness = '7.5T';
                    sizeLabel = '115x800mm / 165x1200mm / 395x800mm';
                    packing = '박스단위';
                } else if (cleanLine.includes('세라')) {
                    division = '세라';
                    thickness = '7.5T';
                    sizeLabel = '95x800mm';
                    packing = '박스단위';
                } else if (cleanLine.includes('제나 내추럴') || cleanLine.includes('제나내추럴')) {
                    division = '제나 내추럴';
                    thickness = '7.5T';
                    if (code === '오크' || code === '티크') {
                        sizeLabel = '90x900mm';
                    } else {
                        sizeLabel = '75x900mm';
                    }
                    packing = '박스단위';
                } else if (cleanLine.includes('포레스타 G')) {
                    division = '포레스타 G';
                    thickness = '10.5T';
                    sizeLabel = '190x1615mm';
                    packing = '박스단위';
                } else if (cleanLine.includes('포레스타')) {
                    division = '포레스타';
                    thickness = '10.5T';
                    sizeLabel = '165x1200mm';
                    packing = '박스단위';
                } else if (cleanLine.includes('그린 125')) {
                    division = '그린 125';
                    thickness = '10.5T';
                    sizeLabel = '125x800mm';
                    packing = '박스단위';
                } else if (cleanLine.includes('그린 165')) {
                    division = '그린 165';
                    thickness = '10.5T';
                    sizeLabel = '165x1200mm';
                    packing = '박스단위';
                } else if (cleanLine.includes('그린 190')) {
                    division = '그린 190';
                    thickness = '10.5T';
                    sizeLabel = '190x1615mm';
                    packing = '박스단위';
                } else if (cleanLine.includes('그린 230')) {
                    division = '그린 230';
                    thickness = '10.5T';
                    sizeLabel = '230x2430mm';
                    packing = '박스단위';
                } else if (cleanLine.includes('그린 스퀘어 395') || cleanLine.includes('그린스퀘어 395') || cleanLine.includes('그린스퀘어395')) {
                    division = '그린 스퀘어 395';
                    thickness = '10.5T';
                    sizeLabel = '395x800mm';
                    packing = '박스단위';
                } else if (cleanLine.includes('그린 스퀘어 597') || cleanLine.includes('그린스퀘어 597') || cleanLine.includes('그린스퀘어597')) {
                    division = '그린 스퀘어 597';
                    thickness = '10.5T';
                    sizeLabel = '597x597mm';
                    packing = '박스단위';
                } else if (cleanLine.includes('그린')) {
                    division = '그린';
                    thickness = '10.5T';
                    sizeLabel = '규격별 상이';
                    packing = '박스단위';
                } else {
                    division = parts[parts.length - 1] || '기타';
                    thickness = '7.5T';
                    sizeLabel = '규격별 상이';
                    packing = '박스단위';
                }
            }
            break;
        }
            break;

        case '벽지':
            if (brand.includes('신한')) {
                materialType = line.includes('실크') || line.includes('스케치') || line.includes('리빙') || line.includes('월가드') ? "실크" : "합지";
                if (line.includes('방염') || (brandFolder && brandFolder.includes('방염'))) {
                    materialType = "방염";
                }

                if (materialType === "실크") {
                    price = 45000;
                } else if (materialType === "합지") {
                    price = 23000;
                } else if (materialType === "방염") {
                    price = 68000;
                }
            } else if (brand === 'LX') {
                if (line.includes('방염') || (brandFolder && brandFolder.includes('방염')) || uCode.includes('방염')) {
                    materialType = "방염";
                } else if (line.includes('디아망') || uCode.startsWith('PR0') || uCode.startsWith('PRO') || uCode.startsWith('DF')) {
                    materialType = "디아망";
                } else if (uCode.startsWith('4') || line.includes('합지')) {
                    materialType = "합지";
                } else {
                    materialType = "실크";
                }

                if (materialType === "합지") {
                    price = 23000;
                } else if (materialType === "실크") {
                    price = 45000;
                } else if (materialType === "디아망") {
                    price = 65000;
                } else if (materialType === "방염") {
                    price = 68000;
                }
            } else if (brand === '제일') {
                materialType = line.includes('실크') ? "실크" : "합지";
                if (!line) materialType = "합지";
            } else if (brand === '서울') {
                if (line.includes('프리미엄')) {
                    price = 45000;
                    materialType = "프리미엄";
                    sizeLabel = "1.06m(W) x 15.6m(H) / Roll";
                    packing = "1 Roll / Box";
                } else if (line.includes('합지')) {
                    price = 23000;
                    materialType = "합지";
                    sizeLabel = "93cm(W) x 17.75m(H) / Roll";
                    packing = "6 Roll / Box";
                } else if (line.includes('실크')) {
                    price = 45000;
                    materialType = "실크";
                    sizeLabel = "1.06m(W) x 15.6m(H) / Roll";
                    packing = "4 Roll / Box";
                } else if (line.includes('방염')) {
                    price = 68000;
                    materialType = "방염";
                    sizeLabel = "1.06m(W) x 15.6m(H) / Roll";
                    packing = "4 Roll / Box";
                } else {
                    return { skip: true };
                }
            } else if (brand === '개나리') {
                if (line.includes('프리미엄')) {
                    price = 45000;
                    materialType = "프리미엄";
                    sizeLabel = "1.06m(W) x 15.6m(H) / Roll";
                    packing = "2 Roll";
                } else if (line.includes('로하스')) {
                    price = 87000;
                    materialType = "실크";
                    sizeLabel = "1.06m(W) x 15.6m(H) / Roll (16.43㎡)";
                    packing = "4 Roll";
                } else if (line.includes('합지(소폭)')) {
                    price = 23000;
                    materialType = "합지(소폭)";
                    sizeLabel = "0.53m(W) x 12.5m(H) / Roll";
                    packing = "20 Roll / Box";
                } else if (line.includes('합지(장폭)')) {
                    price = 23000;
                    materialType = "합지(장폭)";
                    sizeLabel = "0.93m(W) x 17.75m(H) / Roll (16.50㎡)";
                    packing = "6 R / Box";
                } else if (line.includes('합지')) {
                    materialType = "합지";
                } else if (line.includes('아트북')) {
                    price = "57,000 / 54,000";
                    materialType = "실크";
                    sizeLabel = "1.06m(W) x 15.6m(H) / Roll (16.43㎡)";
                    packing = "4 Roll / Box";
                } else if (line.includes('실크')) {
                    price = 45000;
                    materialType = "실크";
                    sizeLabel = "1.06m(W) x 15.6m(H) / Roll (16.43㎡)";
                    packing = "4 Roll";
                } else if (line.includes('방염')) {
                    price = 45000;
                    materialType = "방염";
                    sizeLabel = "1.06m(W) x 15.6m(H) / Roll (16.43㎡)";
                    packing = "4 Roll";
                }
            } else if (brand === '디아이디') {
                if (line.includes('NO.') || line.includes('실크')) {
                    materialType = "실크";
                    sizeLabel = "1.06m*15.6m";
                    if (line.includes('NO.9') || (brandFolder && brandFolder.includes('NO.9'))) {
                        price = 62000;
                    } else if (line.includes('NO.7') || (brandFolder && brandFolder.includes('NO.7'))) {
                        price = 45000;
                    } else if (line.includes('NO.5') || (brandFolder && brandFolder.includes('NO.5'))) {
                        price = 45000;
                    }
                } else if (line.includes('더원') || line.includes('합지')) {
                    materialType = "합지";
                    sizeLabel = "93cm*17.75m";
                } else if (line.includes('방염')) {
                    materialType = "방염";
                    sizeLabel = "1.06m*15.6m";
                }
            }
            
            // Global fallback for 방염 if not explicitly handled above
            if (line.includes('방염') || fileName.includes('방염') || (brandFolder && brandFolder.includes('방염'))) {
                materialType = "방염";
            }
            break;
        case '러버타일':
            if (brand === '아이바닥') {
                    let overrideName = `러버타일 ${code}`;
                    let overrideLine = "";
                    
                    const coinCodes = ['CT101', 'CT402', 'CT54', 'CT23', 'CT11', 'CT83', 'CT86', 'CT56', 'CT806', 'CT82', 'CT43', 'CT93', 'CT52', 'CT57', 'CT921', 'CT10', 'CT94', 'CT47', 'CT91'];
                    const sheetCodes = ['STM1021', 'STM3021'];
                    const corkCodes = ['NMC40', 'NMC10', 'NMC33'];
                    const megaCoinCodes = ['NMR44', 'NMR48', 'NMR88', 'NMR93', 'NMR31'];
                    const megaEmboCodes = ['NMH44', 'NMH48', 'NMH88', 'NMH93', 'NMH31'];

                    if (coinCodes.some(c => uCode.includes(c))) {
                        thickness = "3.0T / 4.0T";
                        sizeLabel = "500x500mm";
                        overrideLine = "COIN TILE";
                    } else if (sheetCodes.some(c => uCode.includes(c))) {
                        thickness = "2.0T / 3.0T";
                        sizeLabel = "1.2m x 12~15m";
                        overrideLine = "SAFETY / SHEET";
                    } else if (corkCodes.some(c => uCode.includes(c))) {
                        thickness = "3.0T";
                        sizeLabel = "500x500mm";
                        overrideLine = "MEGA CORK";
                    } else if (megaCoinCodes.some(c => uCode.includes(c))) {
                        thickness = "3.0T / 4.0T";
                        sizeLabel = "500x500mm";
                        overrideLine = "MEGA COIN";
                    } else if (megaEmboCodes.some(c => uCode.includes(c))) {
                        thickness = "3.0T / 3.5T";
                        sizeLabel = "500x500mm";
                        overrideLine = "MEGA EMBO";
                    }
                    
                    return { price, sizeLabel, packing, thickness, type, materialType, brand, division, overrideName, overrideLine };
                }
            break;
        case '카페트타일':
            if (brand === '스완') {
                if (line.includes('롤 카페트') || line.includes('롤카페트')) {
                    thickness = "9.0mm(±0.5mm)";
                    sizeLabel = "폭 364cm ~ 366cm";
                } else if (uCode.startsWith('SK')) {
                    sizeLabel = "500mm x 500mm";
                    packing = "16pcs / 4m²";
                }
            } else if (brand === '코오롱') {
                thickness = "6.5mm(±0.3)";
                sizeLabel = "500x500mm";
                packing = "20pcs / 5m²";
            }
            break;
    }

    return { price, sizeLabel, packing, thickness, type, materialType, brand, division, overrideName, overrideLine };
}

function processDirectory(dirPath, category, brandFolder, lineFolder) {
    let items = [];
    if (!fs.existsSync(dirPath)) return items;

    const files = fs.readdirSync(dirPath, { withFileTypes: true });

    files.forEach(file => {
        const fullPath = path.join(dirPath, file.name);

        if (file.isDirectory()) {
            if (/상세페이지|시공사례|시공이미지|상세이미지/i.test(file.name)) return;
            if (!brandFolder) {
                items = items.concat(processDirectory(fullPath, category, file.name, ""));
            } else if (!lineFolder) {
                items = items.concat(processDirectory(fullPath, category, brandFolder, file.name));
            } else {
                items = items.concat(processDirectory(fullPath, category, brandFolder, lineFolder + "_" + file.name));
            }
        } else if (/\.(jpg|jpeg|png|webp|avif)$/i.test(file.name)) {
            // Ignore _detail, _original, _installation, _시공 for primary mapping as they should be deduped
            if (file.name.toLowerCase().includes('_detail') && !dirPath.includes('숲 옥2.2')) return;
            if (file.name.toLowerCase().includes('_installation') || file.name.includes('_시공')) return;
            
            const nameOnly = path.parse(file.name).name.replace(/_original$/i, '');
            
            // Guess Code from Name
            let codeMatch = nameOnly.match(/[A-Za-z0-9\-\_]+/g);
            let rawCode = codeMatch ? codeMatch[0] : nameOnly.trim().split(' ')[0];
            
            // Cleanup generic prefixes like "1. ", "내지_데코_"
            // Strip suffixes like _0, _1, _2, _detail, _thumb, _original
            let cleanName = nameOnly.replace(/^\d+\.\s*/, '').replace(/^내지_데코_/, '')
                              .replace(/_?(detail|thumb|original)$/i, '')
                              .replace(/_\d{1,2}$/, '') // strip _0, _1, _2 up to 2 digits max
                              .replace(/_$/, ''); // strip trailing underscore
                              
            // Custom cleanup for Gujeong (구정) & Eagon (이건) 마루
            if (category === '마루' && brandFolder) {
                if (brandFolder.includes('구정')) {
                    // Strip leading numbers like 01_ or 06_
                    cleanName = cleanName.replace(/^\d+_/, '');
                    
                    if (lineFolder === '강마루') {
                        if (cleanName.includes('강마루_패턴마루_')) {
                            cleanName = cleanName.replace(/^강마루_패턴마루_/, '') + ' (패턴)';
                        } else if (cleanName.includes('강마루_일자마루_')) {
                            cleanName = cleanName.replace(/^강마루_일자마루_/, '');
                        }
                    } else if (lineFolder === '그랜드 텍스쳐') {
                        cleanName = cleanName.replace(/^그랜드_/, '').replace(/_\d+$/, '');
                    }
                }
            }
                              
            let words = cleanName.trim().split(/\s+/);
            let finalCode = words[0];
            if (words.length > 1 && /^\d+/.test(words[1])) {
                finalCode += ' ' + words[1];
            }
            if (brandFolder && brandFolder.toLowerCase().includes('yousung')) {
                finalCode = words[words.length - 1]; 
            }

            // Convert contiguous 3-letter + numbers to spaced format (e.g. DBT3066 -> DBT 3066)
            if (/^[A-Za-z]{3}\d{4,}$/.test(finalCode)) {
                finalCode = finalCode.replace(/^([A-Za-z]{3})(\d{4,})$/, '$1 $2');
            }

            // For LX Decotiles, drop descriptive text and just use the spaced code as name
            if (category === '데코타일' && brandFolder && brandFolder.includes('LX')) {
                cleanName = finalCode;
            }

            // For Maru (마루), use the full cleaned name as the code to prevent collisions and keep full color name
            if (category === '마루') {
                finalCode = cleanName;
            }
            
            // Build ID
            let idPrefix = brandFolder ? brandFolder.slice(0, 2).toUpperCase() : 'XX';
            let id = lineFolder ? `${idPrefix}-${lineFolder}_${finalCode}` : `${idPrefix}-${finalCode}`;
            
            if (category === '데코타일') {
                if (brandFolder.includes('dongshin')) id = `DS-${finalCode}`;
                if (brandFolder.includes('KCC')) id = finalCode;
                if (brandFolder.includes('LX')) id = `LX-${finalCode}`;
                if (brandFolder.toLowerCase().includes('noksu')) id = `NOKSU-${finalCode}`;
                if (brandFolder.toLowerCase().includes('jaeyoung') || brandFolder.includes('재영')) id = `JY-${finalCode}`;
            } else if (category === '벽지' && brandFolder.includes('LX')) {
                id = lineFolder ? `LXW-${lineFolder}_${finalCode}` : `LXW-${finalCode}`;
            } else if (category === '벽지' && brandFolder.includes('개나리')) {
                id = lineFolder ? `개나-${lineFolder}_${finalCode}` : `개나-${finalCode}`;
            } else if (category === '벽지' && brandFolder.includes('서울')) {
                id = lineFolder ? `서울-${lineFolder}_${finalCode}` : `서울-${finalCode}`;
            } else if (category === '벽지' && brandFolder.includes('디아이디')) {
                id = lineFolder ? `DID-${lineFolder}_${finalCode}` : `DID-${finalCode}`;
            }

            const activeLine = lineFolder || "";
            const computedBrand = extractBrand(brandFolder || "기타", category);
            if (category === '러버타일' && computedBrand === '아이바닥') {
                id = `러버타일-아이바닥-${finalCode.toLowerCase()}`;
            }

            // Apply rules
            const rules = applyRules(category, computedBrand, activeLine, file.name, cleanName, id, finalCode, brandFolder);

            // Skip if rule tells us to
            if (rules.skip) return;

            // De-dupe check 
            const existingIdx = items.findIndex(i => i.id === id);
            if (existingIdx !== -1) return;
            if (category === '장판' && id.includes('XCF3441')) {
                require('fs').appendFileSync('debug_output.log', JSON.stringify({id, brandFolder, activeLine, rules}) + '\n');
            }

            items.push({
                id: id,
                code: finalCode,
                name: rules.overrideName || cleanName,
                brand: rules.brand || computedBrand,
                category: category,
                line: rules.overrideLine || activeLine.replace(/_$/, ''),
                price: rules.price,
                thumbnail: getMd5StorageKey(fullPath),
                images: [getMd5StorageKey(fullPath)],
                materialType: rules.materialType || undefined,
                type: rules.type || undefined,
                thickness: rules.thickness || undefined,
                specs: (rules.thickness || rules.sizeLabel || rules.packing || rules.division) ? {
                    division: rules.division,
                    thickness: rules.thickness,
                    size: rules.sizeLabel,
                    packing: rules.packing
                } : undefined
            });
        }
    });

    return items;
}

console.log("Generating fresh materials database from file structure...");

let allMaterials = [];
if (fs.existsSync(MATERIALS_DIR)) {
    const categories = fs.readdirSync(MATERIALS_DIR, { withFileTypes: true })
                         .filter(dirent => dirent.isDirectory())
                         .map(dirent => dirent.name);

    categories.forEach(cat => {
        allMaterials = allMaterials.concat(processDirectory(path.join(MATERIALS_DIR, cat), cat, "", ""));
    });
}

// Optional: Fallbacks for highly specific IDs that might have got parsed weirdly 
// (can be appended if needed)

const uniqueBrands = [...new Set(allMaterials.map(m => m.brand))];
const brandsByCategory = {};
allMaterials.forEach(m => {
    if (!brandsByCategory[m.category]) brandsByCategory[m.category] = new Set();
    brandsByCategory[m.category].add(m.brand);
});
for (let cat in brandsByCategory) {
    brandsByCategory[cat] = [...brandsByCategory[cat]];
}

const fileContent = `// Auto-generated by scripts/build_materials_db.cjs based on folder structure
export const ALL_BRANDS = ${JSON.stringify(uniqueBrands, null, 2)};

export const BRANDS_BY_CATEGORY = ${JSON.stringify(brandsByCategory, null, 2)};

export const materials = ${JSON.stringify(allMaterials, null, 2)};
`;

fs.writeFileSync(OUTPUT_FILE, fileContent, 'utf-8');
console.log(`Generated database with ${allMaterials.length} items to ${OUTPUT_FILE}`);
