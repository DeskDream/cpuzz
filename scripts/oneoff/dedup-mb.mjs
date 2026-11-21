// 主板榜去重：删除 18 条与全大写简名组重复的"品牌前缀 Title Case"条目（保留先出现的全大写组）
import fs from 'node:fs';

const DUP_NAMES = [
  'ASUS ROG Crosshair X870E Hero',
  'ASUS ROG Crosshair X670E Hero',
  'MSI MPG X870E Carbon WiFi',
  'ASUS ROG Maximus Z790 Hero',
  'Gigabyte X870E Aorus Pro Ice',
  'MSI MPG X670E Carbon WiFi',
  'MSI MPG Z790 Edge WiFi',
  'MSI MAG B850 Tomahawk Max WiFi',
  'ASUS TUF Gaming Z790-Plus WiFi',
  'MSI MAG B650 Tomahawk WiFi',
  'ASUS TUF Gaming B650-Plus WiFi',
  'Gigabyte B650 Aorus Elite AX',
  'Gigabyte B550 Aorus Master',
  'Gigabyte B760M Aorus Elite AX',
  'ASUS ROG Strix B550-F Gaming',
  'ASUS Prime X570-Pro',
  'MSI MAG B550 Tomahawk',
  'ASUS Prime H610M-A D4',
];

const src = fs.readFileSync('data.js', 'utf8');
const lines = src.split('\n');
const removed = [];
const out = lines.filter(line => {
  const hit = DUP_NAMES.find(n => line.includes(`{ name: '${n}',`));
  if (hit) { removed.push(hit); return false; }
  return true;
});
if (removed.length !== DUP_NAMES.length) {
  console.error('删除数量不符: 预期', DUP_NAMES.length, '实际', removed.length);
  const missing = DUP_NAMES.filter(n => !removed.includes(n));
  console.error('未匹配:', missing);
  process.exit(1);
}
fs.writeFileSync('data.js', out.join('\n'));
console.log('已删除', removed.length, '条重复条目');
