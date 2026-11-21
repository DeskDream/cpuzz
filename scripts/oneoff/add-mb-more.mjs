// add-mb-more.mjs — 主板榜扩充：复用 add-mb.mjs 的评分口径（NNLS 拟合 + 特征函数）
// 候选板全部为真实在售/已售型号；供电相数按厂商官方页公开参数，个别取近似值
import fs from 'fs';
import vm from 'vm';
import { pgnnls } from './nnls.mjs';

const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');

// 芯片组模板：gen=定位权重（沿用 add-mb.mjs 的 CHIP_GEN），pcie/m2g=接口代际，memGen/memSpd=内存
const CHIP = {
  'AMD B350': { gen: 50, pcie: 3, m2g: 3, memGen: 2, memSpd: 3200, slot: 'AM4' },
  'AMD X370': { gen: 54, pcie: 3, m2g: 3, memGen: 2, memSpd: 3466, slot: 'AM4' },
  'AMD A520': { gen: 48, pcie: 3, m2g: 3, memGen: 2, memSpd: 3200, slot: 'AM4' },
  'AMD B450': { gen: 56, pcie: 3, m2g: 3, memGen: 2, memSpd: 3600, slot: 'AM4' },
  'AMD X470': { gen: 58, pcie: 3, m2g: 3, memGen: 2, memSpd: 3600, slot: 'AM4' },
  'AMD B550': { gen: 68, pcie: 4, m2g: 4, memGen: 2, memSpd: 4000, slot: 'AM4' },
  'AMD X570': { gen: 70, pcie: 4, m2g: 4, memGen: 2, memSpd: 4000, slot: 'AM4' },
  'AMD A620': { gen: 60, pcie: 4, m2g: 4, memGen: 3, memSpd: 6400, slot: 'AM5' },
  'AMD B650': { gen: 78, pcie: 4, m2g: 4, memGen: 3, memSpd: 6400, slot: 'AM5' },
  'AMD B650E': { gen: 82, pcie: 5, m2g: 5, memGen: 3, memSpd: 6400, slot: 'AM5' },
  'AMD X670E': { gen: 86, pcie: 5, m2g: 5, memGen: 3, memSpd: 6400, slot: 'AM5' },
  'AMD X870E': { gen: 88, pcie: 5, m2g: 5, memGen: 3, memSpd: 8000, slot: 'AM5' },
  'AMD B850': { gen: 84, pcie: 5, m2g: 4, memGen: 3, memSpd: 7200, slot: 'AM5' },
  'AMD X399': { gen: 62, pcie: 3, m2g: 3, memGen: 2, memSpd: 3200, slot: 'sTR4' },
  'AMD TRX40': { gen: 72, pcie: 4, m2g: 4, memGen: 2, memSpd: 4000, slot: 'sTRX4' },
  'Intel Z170': { gen: 38, pcie: 3, m2g: 3, memGen: 2, memSpd: 3466, slot: 'LGA1151' },
  'Intel Z270': { gen: 40, pcie: 3, m2g: 3, memGen: 2, memSpd: 3866, slot: 'LGA1151' },
  'Intel Z390': { gen: 46, pcie: 3, m2g: 3, memGen: 2, memSpd: 4266, slot: 'LGA1151' },
  'Intel Z490': { gen: 58, pcie: 4, m2g: 4, memGen: 2, memSpd: 4000, slot: 'LGA1200' },
  'Intel B460': { gen: 52, pcie: 3, m2g: 3, memGen: 2, memSpd: 2933, slot: 'LGA1200' },
  'Intel B560': { gen: 60, pcie: 4, m2g: 4, memGen: 2, memSpd: 4266, slot: 'LGA1200' },
  'Intel Z590': { gen: 64, pcie: 4, m2g: 4, memGen: 2, memSpd: 5000, slot: 'LGA1200' },
  'Intel H610': { gen: 52, pcie: 4, m2g: 4, memGen: 3, memSpd: 5200, slot: 'LGA1700' },
  'Intel B660': { gen: 70, pcie: 4, m2g: 4, memGen: 3, memSpd: 5600, slot: 'LGA1700' },
  'Intel Z690': { gen: 80, pcie: 5, m2g: 5, memGen: 3, memSpd: 6400, slot: 'LGA1700' },
  'Intel B760': { gen: 76, pcie: 5, m2g: 4, memGen: 3, memSpd: 6000, slot: 'LGA1700' },
  'Intel Z790': { gen: 82, pcie: 5, m2g: 5, memGen: 3, memSpd: 7600, slot: 'LGA1700' },
  'Intel Z890': { gen: 88, pcie: 5, m2g: 5, memGen: 3, memSpd: 8000, slot: 'LGA1851' },
  'Intel B860': { gen: 80, pcie: 5, m2g: 4, memGen: 3, memSpd: 6400, slot: 'LGA1851' },
  'Intel X299': { gen: 60, pcie: 3, m2g: 3, memGen: 2, memSpd: 4000, slot: 'LGA2066' },
  'Intel X99': { gen: 62, pcie: 3, m2g: 3, memGen: 2, memSpd: 3333, slot: 'LGA2011-3' },
  'Intel X79': { gen: 58, pcie: 3, m2g: 2, memGen: 1, memSpd: 2400, slot: 'LGA2011' },
  'Intel C612': { gen: 60, pcie: 3, m2g: 3, memGen: 2, memSpd: 2400, slot: 'LGA2011-3' },
};

// [name, brand, year, chipset, 板型, vcore相数, M.2数量, 网络, 内存槽数(缺省4)]
const CANDIDATES = [
  // ---- AMD AM4 ----
  ['ASUS TUF Gaming B550M-Plus', '华硕', 2020, 'AMD B550', 'Micro ATX', 8, 2, '2.5G'],
  ['ASUS Prime B550-Plus', '华硕', 2020, 'AMD B550', 'ATX', 10, 2, '千兆'],
  ['ASUS ROG Strix B550-F Gaming', '华硕', 2020, 'AMD B550', 'ATX', 12, 2, '2.5G'],
  ['ASUS ROG Strix B550-E Gaming', '华硕', 2020, 'AMD B550', 'ATX', 16, 3, '2.5G'],
  ['ASUS ROG Strix B550-I Gaming', '华硕', 2020, 'AMD B550', 'Mini ITX', 8, 2, 'WiFi 6'],
  ['ASUS TUF Gaming B550-Plus', '华硕', 2020, 'AMD B550', 'ATX', 12, 2, '2.5G'],
  ['MSI MAG B550 Tomahawk', '微星', 2020, 'AMD B550', 'ATX', 10, 2, '千兆'],
  ['MSI MAG B550M Mortar', '微星', 2020, 'AMD B550', 'Micro ATX', 8, 2, '2.5G'],
  ['MSI B550M Pro-VDH WiFi', '微星', 2020, 'AMD B550', 'Micro ATX', 6, 2, 'WiFi 6'],
  ['Gigabyte B550 Aorus Elite', '技嘉', 2020, 'AMD B550', 'ATX', 10, 2, '2.5G'],
  ['Gigabyte B550 Aorus Master', '技嘉', 2020, 'AMD B550', 'ATX', 16, 3, 'WiFi 6 + 2.5G'],
  ['Gigabyte B550M Aorus Pro-P', '技嘉', 2020, 'AMD B550', 'Micro ATX', 10, 2, '千兆'],
  ['ASRock B550M Steel Legend', '华擎', 2020, 'AMD B550', 'Micro ATX', 10, 2, '2.5G'],
  ['ASRock B550 Taichi', '华擎', 2020, 'AMD B550', 'ATX', 14, 3, 'WiFi 6 + 2.5G'],
  ['ASUS ROG Crosshair VIII Formula', '华硕', 2019, 'AMD X570', 'ATX', 16, 3, '5G + WiFi 6'],
  ['ASUS ROG Strix X570-E Gaming', '华硕', 2019, 'AMD X570', 'ATX', 14, 2, '2.5G + WiFi 6'],
  ['ASUS Prime X570-Pro', '华硕', 2019, 'AMD X570', 'ATX', 12, 2, '千兆'],
  ['ASUS TUF Gaming X570-Plus', '华硕', 2019, 'AMD X570', 'ATX', 12, 2, '千兆'],
  ['MSI MEG X570 Unify', '微星', 2019, 'AMD X570', 'ATX', 14, 3, '2.5G'],
  ['MSI MPG X570 Gaming Plus', '微星', 2019, 'AMD X570', 'ATX', 10, 2, '千兆'],
  ['MSI MEG X570 Ace', '微星', 2019, 'AMD X570', 'ATX', 14, 3, 'WiFi 6'],
  ['Gigabyte X570 Aorus Elite', '技嘉', 2019, 'AMD X570', 'ATX', 12, 2, '千兆'],
  ['Gigabyte X570 Aorus Ultra', '技嘉', 2019, 'AMD X570', 'ATX', 12, 3, '2.5G'],
  ['ASRock X570 Taichi', '华擎', 2019, 'AMD X570', 'ATX', 14, 3, 'WiFi 6'],
  ['ASRock X570S PG Riptide', '华擎', 2021, 'AMD X570', 'ATX', 12, 3, '2.5G'],
  ['MSI B450 Tomahawk', '微星', 2018, 'AMD B450', 'ATX', 8, 2, '千兆'],
  ['MSI B450M Mortar', '微星', 2018, 'AMD B450', 'Micro ATX', 8, 2, '千兆'],
  ['ASRock B450M Pro4', '华擎', 2018, 'AMD B450', 'Micro ATX', 6, 2, '千兆'],
  ['ASUS Prime B450-Plus', '华硕', 2018, 'AMD B450', 'ATX', 8, 2, '千兆'],
  ['ASUS ROG Strix B450-F Gaming', '华硕', 2018, 'AMD B450', 'ATX', 8, 2, '千兆'],
  ['Gigabyte B450 Aorus Pro', '技嘉', 2018, 'AMD B450', 'ATX', 10, 2, '千兆'],
  ['ASUS ROG Crosshair VII Hero', '华硕', 2018, 'AMD X470', 'ATX', 12, 2, '千兆'],
  ['MSI X470 Gaming Plus', '微星', 2018, 'AMD X470', 'ATX', 10, 2, '千兆'],
  ['ASUS ROG Strix X470-F Gaming', '华硕', 2018, 'AMD X470', 'ATX', 12, 2, '千兆'],
  ['Gigabyte X470 Aorus Ultra Gaming', '技嘉', 2018, 'AMD X470', 'ATX', 10, 2, '千兆'],
  ['ASUS ROG Crosshair VI Hero', '华硕', 2017, 'AMD X370', 'ATX', 10, 2, '千兆'],
  ['ASRock AB350 Pro4', '华擎', 2017, 'AMD B350', 'ATX', 8, 2, '千兆'],
  ['ASUS Prime B350-Plus', '华硕', 2017, 'AMD B350', 'ATX', 8, 2, '千兆'],
  ['MSI A520M Vector WiFi', '微星', 2020, 'AMD A520', 'Micro ATX', 6, 2, '千兆'],
  // ---- AMD AM5 ----
  ['ASUS TUF Gaming B650-Plus WiFi', '华硕', 2022, 'AMD B650', 'ATX', 12, 4, 'WiFi 6 + 2.5G'],
  ['ASUS ROG Strix B650-A Gaming WiFi', '华硕', 2022, 'AMD B650', 'ATX', 14, 4, 'WiFi 6E'],
  ['ASUS Prime B650-Plus', '华硕', 2022, 'AMD B650', 'ATX', 12, 4, '2.5G'],
  ['MSI MAG B650 Tomahawk WiFi', '微星', 2022, 'AMD B650', 'ATX', 14, 4, 'WiFi 6E + 2.5G'],
  ['MSI MAG B650M Mortar WiFi', '微星', 2023, 'AMD B650', 'Micro ATX', 12, 2, 'WiFi 6E'],
  ['Gigabyte B650 Aorus Elite AX', '技嘉', 2022, 'AMD B650', 'ATX', 12, 4, 'WiFi 6E + 2.5G'],
  ['Gigabyte B650 Gaming X AX', '技嘉', 2022, 'AMD B650', 'ATX', 10, 4, 'WiFi 6E'],
  ['ASRock B650 Pro RS', '华擎', 2022, 'AMD B650', 'ATX', 10, 4, 'WiFi 6E'],
  ['ASUS ROG Strix B650E-F Gaming WiFi', '华硕', 2022, 'AMD B650E', 'ATX', 16, 4, 'WiFi 6E'],
  ['Gigabyte B650E Aorus X AX', '技嘉', 2022, 'AMD B650E', 'ATX', 14, 4, 'WiFi 6E'],
  ['ASUS ROG Crosshair X670E Hero', '华硕', 2022, 'AMD X670E', 'ATX', 18, 4, '5G + WiFi 6E'],
  ['ASUS ROG Crosshair X670E Extreme', '华硕', 2022, 'AMD X670E', 'E-ATX', 20, 5, '5G + WiFi 6E'],
  ['ASUS ROG Strix X670E-E Gaming', '华硕', 2022, 'AMD X670E', 'ATX', 16, 4, '5G + WiFi 6E'],
  ['ASUS ProArt X670E-Creator WiFi', '华硕', 2022, 'AMD X670E', 'ATX', 16, 3, '10G + WiFi 6E'],
  ['MSI MPG X670E Carbon WiFi', '微星', 2022, 'AMD X670E', 'ATX', 16, 4, 'WiFi 6E + 2.5G'],
  ['Gigabyte X670E Aorus Master', '技嘉', 2022, 'AMD X670E', 'ATX', 16, 4, '5G + WiFi 6E'],
  ['ASRock X670E Taichi', '华擎', 2022, 'AMD X670E', 'E-ATX', 18, 4, '5G + WiFi 6E'],
  ['ASUS ROG Crosshair X870E Hero', '华硕', 2024, 'AMD X870E', 'ATX', 18, 4, '5G + WiFi 7'],
  ['ASUS ROG Strix X870E-E Gaming', '华硕', 2024, 'AMD X870E', 'ATX', 16, 4, 'WiFi 7'],
  ['ASUS TUF Gaming X870-Plus WiFi', '华硕', 2024, 'AMD X870E', 'ATX', 14, 4, 'WiFi 7'],
  ['MSI MPG X870E Carbon WiFi', '微星', 2024, 'AMD X870E', 'ATX', 16, 4, 'WiFi 7'],
  ['Gigabyte X870E Aorus Pro Ice', '技嘉', 2024, 'AMD X870E', 'ATX', 14, 4, 'WiFi 7'],
  ['Gigabyte X870E Aorus Master', '技嘉', 2024, 'AMD X870E', 'E-ATX', 16, 4, '5G + WiFi 7'],
  ['ASRock X870E Taichi', '华擎', 2024, 'AMD X870E', 'E-ATX', 18, 4, '5G + WiFi 7'],
  ['ASUS TUF Gaming B850-Plus WiFi', '华硕', 2025, 'AMD B850', 'ATX', 12, 4, 'WiFi 7'],
  ['MSI MAG B850 Tomahawk Max WiFi', '微星', 2025, 'AMD B850', 'ATX', 14, 4, 'WiFi 7'],
  ['Gigabyte B850 Aorus Elite WiFi7', '技嘉', 2025, 'AMD B850', 'ATX', 12, 4, 'WiFi 7'],
  ['ASRock B850 Pro RS WiFi', '华擎', 2025, 'AMD B850', 'ATX', 10, 4, 'WiFi 7'],
  ['MSI PRO A620M-E', '微星', 2023, 'AMD A620', 'Micro ATX', 6, 1, '千兆'],
  ['Gigabyte A620M S2H', '技嘉', 2023, 'AMD A620', 'Micro ATX', 6, 1, '千兆'],
  ['ASUS ROG Zenith Extreme', '华硕', 2018, 'AMD X399', 'E-ATX', 16, 3, '千兆', 8],
  ['ASUS ROG Strix TRX40-E Gaming', '华硕', 2019, 'AMD TRX40', 'ATX', 14, 3, '2.5G'],
  ['Gigabyte TRX40 Aorus Pro WiFi', '技嘉', 2019, 'AMD TRX40', 'ATX', 12, 3, 'WiFi 6'],

  // ---- Intel ----
  ['ASUS ROG Maximus VIII Hero', '华硕', 2015, 'Intel Z170', 'ATX', 10, 2, '千兆'],
  ['MSI Z170A Gaming Pro Carbon', '微星', 2015, 'Intel Z170', 'ATX', 10, 2, '千兆'],
  ['Gigabyte Z170X Gaming 7', '技嘉', 2015, 'Intel Z170', 'ATX', 10, 3, '千兆'],
  ['ASUS ROG Maximus IX Hero', '华硕', 2017, 'Intel Z270', 'ATX', 10, 3, '千兆'],
  ['MSI Z270 Gaming Pro Carbon', '微星', 2017, 'Intel Z270', 'ATX', 10, 2, '千兆'],
  ['ASRock Z270 Taichi', '华擎', 2017, 'Intel Z270', 'ATX', 12, 2, '千兆'],
  ['ASUS ROG Maximus XI Hero', '华硕', 2018, 'Intel Z390', 'ATX', 10, 3, '千兆'],
  ['ASUS Prime Z390-A', '华硕', 2018, 'Intel Z390', 'ATX', 10, 2, '千兆'],
  ['MSI MPG Z390 Gaming Edge AC', '微星', 2018, 'Intel Z390', 'ATX', 8, 2, '千兆'],
  ['Gigabyte Z390 Aorus Pro WiFi', '技嘉', 2018, 'Intel Z390', 'ATX', 12, 3, '千兆'],
  ['ASRock Z390 Taichi', '华擎', 2018, 'Intel Z390', 'ATX', 12, 3, '千兆'],
  ['ASUS ROG Maximus XII Hero', '华硕', 2020, 'Intel Z490', 'ATX', 12, 3, 'WiFi 6 + 2.5G'],
  ['ASUS ROG Strix Z490-E Gaming', '华硕', 2020, 'Intel Z490', 'ATX', 12, 3, '2.5G + WiFi 6'],
  ['MSI MPG Z490 Gaming Edge WiFi', '微星', 2020, 'Intel Z490', 'ATX', 10, 3, 'WiFi 6'],
  ['MSI MEG Z490 Unify', '微星', 2020, 'Intel Z490', 'ATX', 12, 3, '2.5G + WiFi 6'],
  ['Gigabyte Z490 Aorus Elite AC', '技嘉', 2020, 'Intel Z490', 'ATX', 12, 3, '千兆'],
  ['MSI B460M Mortar', '微星', 2020, 'Intel B460', 'Micro ATX', 8, 2, '千兆'],
  ['ASUS Prime B460-Plus', '华硕', 2020, 'Intel B460', 'ATX', 8, 2, '千兆'],
  ['MSI MAG B560 Tomahawk WiFi', '微星', 2021, 'Intel B560', 'ATX', 10, 3, 'WiFi 6'],
  ['ASUS TUF Gaming B560M-Plus WiFi', '华硕', 2021, 'Intel B560', 'Micro ATX', 8, 2, 'WiFi 6'],
  ['Gigabyte B560M Aorus Elite', '技嘉', 2021, 'Intel B560', 'Micro ATX', 10, 2, '千兆'],
  ['ASUS ROG Maximus XIII Hero', '华硕', 2021, 'Intel Z590', 'ATX', 12, 3, 'WiFi 6E + 2.5G'],
  ['ASUS ROG Strix Z590-E Gaming WiFi', '华硕', 2021, 'Intel Z590', 'ATX', 12, 3, 'WiFi 6E + 2.5G'],
  ['MSI MPG Z590 Gaming Edge WiFi', '微星', 2021, 'Intel Z590', 'ATX', 10, 3, 'WiFi 6'],
  ['Gigabyte Z590 Aorus Elite', '技嘉', 2021, 'Intel Z590', 'ATX', 12, 3, '2.5G'],
  ['ASUS ROG Maximus Z690 Hero', '华硕', 2021, 'Intel Z690', 'ATX', 14, 5, 'WiFi 6E + 2.5G'],
  ['ASUS ROG Strix Z690-A Gaming WiFi D4', '华硕', 2022, 'Intel Z690', 'ATX', 12, 4, 'WiFi 6 + 2.5G'],
  ['MSI MPG Z690 Edge WiFi DDR4', '微星', 2022, 'Intel Z690', 'ATX', 12, 4, 'WiFi 6'],
  ['MSI MAG Z690 Tomahawk WiFi', '微星', 2021, 'Intel Z690', 'ATX', 14, 4, 'WiFi 6 + 2.5G'],
  ['Gigabyte Z690 Aorus Elite AX', '技嘉', 2022, 'Intel Z690', 'ATX', 14, 3, 'WiFi 6 + 2.5G'],
  ['MSI MAG B660M Mortar WiFi', '微星', 2022, 'Intel B660', 'Micro ATX', 8, 2, 'WiFi 6'],
  ['ASUS Prime B660-Plus D4', '华硕', 2022, 'Intel B660', 'ATX', 10, 3, '2.5G'],
  ['Gigabyte B660 Gaming X AX', '技嘉', 2022, 'Intel B660', 'ATX', 10, 3, 'WiFi 6'],
  ['MSI PRO H610M-B', '微星', 2022, 'Intel H610', 'Micro ATX', 6, 1, '千兆'],
  ['ASUS Prime H610M-A D4', '华硕', 2022, 'Intel H610', 'Micro ATX', 6, 1, '千兆'],
  ['ASUS ROG Maximus Z790 Hero', '华硕', 2022, 'Intel Z790', 'ATX', 16, 5, 'WiFi 6E + 2.5G'],
  ['MSI MEG Z790 ACE', '微星', 2022, 'Intel Z790', 'E-ATX', 16, 5, '5G + WiFi 7'],
  ['ASUS ROG Strix Z790-A Gaming WiFi', '华硕', 2022, 'Intel Z790', 'ATX', 14, 4, 'WiFi 6E'],
  ['ASUS TUF Gaming Z790-Plus WiFi', '华硕', 2022, 'Intel Z790', 'ATX', 14, 4, 'WiFi 6 + 2.5G'],
  ['MSI MPG Z790 Edge WiFi', '微星', 2022, 'Intel Z790', 'ATX', 14, 5, 'WiFi 6E'],
  ['MSI MAG Z790 Tomahawk WiFi', '微星', 2023, 'Intel Z790', 'ATX', 14, 4, 'WiFi 6E'],
  ['Gigabyte Z790 Aorus Elite X', '技嘉', 2023, 'Intel Z790', 'ATX', 14, 4, 'WiFi 6E'],
  ['ASRock Z790 PG Riptide WiFi', '华擎', 2023, 'Intel Z790', 'ATX', 12, 3, 'WiFi 6E'],
  ['MSI MAG B760 Mortar WiFi', '微星', 2023, 'Intel B760', 'Micro ATX', 10, 2, 'WiFi 6'],
  ['ASUS Prime B760-Plus', '华硕', 2023, 'Intel B760', 'ATX', 10, 3, '2.5G'],
  ['Gigabyte B760 Aorus Elite AX', '技嘉', 2023, 'Intel B760', 'ATX', 12, 4, 'WiFi 6E'],
  ['Gigabyte B760M Aorus Elite AX', '技嘉', 2023, 'Intel B760', 'Micro ATX', 10, 3, 'WiFi 6E'],
  ['ASRock B760M Pro RS WiFi', '华擎', 2023, 'Intel B760', 'Micro ATX', 8, 2, 'WiFi 6'],
  ['ASUS ROG Maximus Z890 Hero', '华硕', 2024, 'Intel Z890', 'ATX', 16, 5, '5G + WiFi 7'],
  ['ASUS ROG Strix Z890-E Gaming WiFi', '华硕', 2024, 'Intel Z890', 'ATX', 14, 4, 'WiFi 7'],
  ['MSI MPG Z890 Edge Ti WiFi', '微星', 2024, 'Intel Z890', 'ATX', 14, 4, 'WiFi 7'],
  ['Gigabyte Z890 Aorus Elite WiFi7', '技嘉', 2024, 'Intel Z890', 'ATX', 14, 4, 'WiFi 7'],
  ['MSI MAG B860 Tomahawk WiFi', '微星', 2025, 'Intel B860', 'ATX', 12, 3, 'WiFi 7'],
  ['ASUS Prime B860-Plus WiFi', '华硕', 2025, 'Intel B860', 'ATX', 10, 3, 'WiFi 7'],

  // ---- Intel HEDT / 服务器 ----
  ['ASUS Prime X299 Deluxe', '华硕', 2017, 'Intel X299', 'ATX', 8, 3, '千兆', 8],
  ['MSI X299 Gaming Pro Carbon AC', '微星', 2017, 'Intel X299', 'ATX', 10, 2, '千兆'],
  ['Gigabyte X299 Aorus Gaming 7', '技嘉', 2017, 'Intel X299', 'ATX', 8, 3, '千兆', 8],
  ['ASUS X99 Deluxe', '华硕', 2014, 'Intel X99', 'ATX', 8, 1, '千兆', 8],
  ['ASUS X99-A', '华硕', 2014, 'Intel X99', 'ATX', 8, 1, '千兆', 8],
  ['MSI X99S Gaming Pro Carbon', '微星', 2014, 'Intel X99', 'ATX', 10, 2, '千兆', 8],
  ['ASUS P9X79 Pro', '华硕', 2012, 'Intel X79', 'ATX', 8, 0, '千兆', 8],
  ['Supermicro X10SRi-F', '超微', 2015, 'Intel C612', 'ATX', 8, 1, '双千兆', 8],
];

const BRAND_PREMIUM = { '华硕': 4, '微星': 3, '技嘉': 3, '华擎': 2, '超微': 1 };

// ---- 与 add-mb.mjs 相同的特征与评分逻辑 ----
function feat(it) {
  const g = k => { const r = it.m.find(x => x[0] === k); return r ? String(r[1]) : ''; };
  const chipset = g('芯片组'), form = g('板型');
  const mem = g('内存支持'), pcie = g('PCIe 标准'), m2 = g('M.2 接口');
  const net = g('网络'), vrm = g('供电规模');
  const slots = +(mem.match(/(\d+)\s*×/) || [0, 0])[1];
  const memSpd = +(mem.match(/(\d{4})/) || [0, 0])[1];
  const pcieReal = /实走\s*PCIe\s*2\.0/i.test(pcie) ? 2 : /5\.0/.test(pcie) ? 5 : /4\.0/.test(pcie) ? 4 : /3\.0/.test(pcie) ? 3 : 2;
  const m2n = +(m2.match(/(\d+)\s*×/) || [0, 0])[1];
  const m2Gen = /5\.0/.test(m2) ? 5 : /4\.0/.test(m2) ? 4 : /3\.0/.test(m2) ? 3 : 2;
  const netT = /10G/.test(net) ? 7 : /WiFi 7/.test(net) ? 7 : /WiFi 6E/.test(net) ? 6 : /WiFi 6/.test(net) ? 5 : /5G/.test(net) ? 5 : /双千兆|双 1G|双 10G/.test(net) ? 4 : /2\.5G/.test(net) ? 4 : 3;
  let phases;
  if (/未标注/.test(vrm)) phases = 8;
  else { const phaseStr = vrm.split(/[（(]/)[0]; phases = (phaseStr.match(/\d+/g) || []).reduce((s, x) => s + +x, 0); }
  const exp = pcieReal + m2n + m2Gen;
  return {
    chipset, brand: it.brand,
    gen: CHIP[chipset] ? CHIP[chipset].gen : 60,
    phases, pcieReal, m2n, m2Gen, netT, exp,
    memGen: /DDR5/.test(mem) ? 3 : /DDR4/.test(mem) ? 2 : /DDR3/.test(mem) ? 1 : 1.5,
    memSpd, slots,
    atx: form === 'ATX' ? 1 : 0,
    wifi: /WiFi/.test(net) ? 1 : 0,
    premium: BRAND_PREMIUM[it.brand] ?? 0,
    score: it.score,
  };
}

// ---- NNLS 复用 nnls.mjs（带单元测试的投影梯度 FISTA）----

const COLS = ['const', 'gen', 'phases', 'exp', 'netT', 'memGen', 'memSpd', 'slots', 'atx', 'wifi', 'premium'];
function row(f) { const o = { const: 1, ...f }; return COLS.map(c => o[c] ?? 0); }
function scoreOf(it) { return Math.max(0, Math.min(100, Math.round(row(feat(it)).reduce((s, v, i) => s + v * W[i], 0)))); }

let W;

async function main() {
  const text = fs.readFileSync('data.js', 'utf8');
  const sandbox = { window: {} };
  vm.runInNewContext(text, sandbox);
  const mbItems = sandbox.window.LADDERS.mb.items;
  const existing = new Set(mbItems.map(x => x.name));

  // 用现有条目拟合权重（与 add-mb.mjs 相同方法）
  const X = mbItems.map(f => row(feat(f))), y = mbItems.map(f => f.score);
  let bestW = null, bestRms = Infinity;
  for (const lam of [0.05, 0.1, 0.3, 1, 3]) {
    const w = pgnnls(X, y, lam, 20000);
    const pred = X.map(r => r.reduce((s, v, i) => s + v * w[i], 0));
    const rms = Math.sqrt(pred.reduce((s, p, i) => s + (p - y[i]) ** 2, 0) / y.length);
    if (rms < bestRms) { bestRms = rms; bestW = w; }
  }
  W = bestW;
  console.log('口径模型 RMS =', bestRms.toFixed(3));

  const items = [], skipped = [];
  for (const c of CANDIDATES) {
    const [name, brand, year, chipset, form, phases, m2, net, slots = 4] = c;
    if (existing.has(name)) { skipped.push([name, '已在库']); continue; }
    const t = CHIP[chipset];
    if (!t) { skipped.push([name, '未知芯片组']); continue; }
    const item = {
      name, brand, year, score: 0,
      m: [
        ['芯片组', chipset, null, null],
        ['板型', form, null, null],
        ['CPU插槽', t.slot, null, null],
        ['内存支持', `${slots} × ${t.memGen === 3 ? 'DDR5' : 'DDR4'}-${t.memSpd}`, t.memSpd, 'high'],
        ['PCIe 标准', `PCIe ${t.pcie}.0 x16`, t.pcie, 'high'],
        ['M.2 接口', m2 === 0 ? '无' : `${m2} × PCIe ${t.m2g}.0`, m2, 'high'],
        ['网络', net, null, null],
        ['供电规模', `${phases} 相`, phases, 'high'],
        ['平台类型', '原生消费级平台', null, null],
      ],
    };
    item.score = scoreOf(item);
    items.push(item);
  }
  console.log(`评分成功 ${items.length} 条 · 跳过 ${skipped.length} 条`);
  skipped.forEach(([n, r]) => console.log(`  skip: ${n} (${r})`));
  if (!items.length) return console.log('无可入库条目');

  const lines = items.sort((a, b) => b.score - a.score).map(it =>
    `      { name: ${q(it.name)}, brand: ${q(it.brand)}, year: ${it.year}, score: ${it.score}, m: [${it.m.map(f => `[${f.map(v => typeof v === 'string' ? q(v) : v).join(', ')}]`).join(', ')}] },`
  ).join('\n');

  // mb 段后是 llm 段
  const anchor = '  llm: {';
  const i = text.indexOf(anchor);
  const closeIdx = text.lastIndexOf('],', i);
  let before = text.slice(0, closeIdx);
  const trimmed = before.replace(/\s+$/, '');
  if (trimmed.endsWith('}')) before = trimmed + ',\n    ';
  else if (!trimmed.endsWith(',')) throw new Error('结尾异常: ' + trimmed.slice(-30));
  fs.writeFileSync('data.js', before + '\n' + lines + '\n' + text.slice(closeIdx));
  console.log(`已写入 ${items.length} 条主板`);
}
function q(s) { return `'${String(s).replace(/'/g, "\\'")}'`; }

main().catch(e => { console.error('失败:', e.message); process.exit(1); });
