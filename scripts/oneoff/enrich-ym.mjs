// oneoff/enrich-ym.mjs — 批量补充 ITEM_YM 发布月份（仅高置信度条目，键名与 data.js 条目名精确匹配）
// 口径：CPU/GPU=官方首发月；Xeon/EPYC=该代家族首发月；SSD=零售上市月；内存=该规格档首发月
// 用法：node scripts/oneoff/enrich-ym.mjs（dry-run）| --write
import fs from 'fs';
import vm from 'vm';

const WRITE = process.argv.includes('--write');
// 这 4 条现有值 2024-07 为公告月，按站内「发布/上市时间」口径修正为上市月 2024-08-08
const OVERRIDE = new Set(['Ryzen 9 9950X', 'Ryzen 9 9900X', 'Ryzen 7 9700X', 'Ryzen 5 9600X']);
const YM = {
  // ===== CPU · AMD 消费级 =====
  'Ryzen 9 9950X3D': '2025-03', 'Ryzen 9 9950X': '2024-08', 'Ryzen 9 9900X3D': '2025-03', 'Ryzen 9 9900X': '2024-08',
  'Ryzen 7 9800X3D': '2024-11', 'Ryzen 7 9700X': '2024-08', 'Ryzen 5 9600X': '2024-08', 'AMD Ryzen 5 9600': '2025-01',
  'Ryzen 9 7950X3D': '2023-02', 'AMD Ryzen 9 7900X3D': '2023-02', 'Ryzen 7 7800X3D': '2023-04',
  'Ryzen 9 7950X': '2022-09', 'Ryzen 9 7900X': '2022-09', 'Ryzen 7 7700X': '2022-09', 'Ryzen 5 7600X': '2022-09',
  'Ryzen 9 7900': '2023-01', 'Ryzen 7 7700': '2023-01', 'Ryzen 5 7600': '2023-01', 
  'Ryzen 9 5950X': '2020-11', 'Ryzen 9 5900X': '2020-11', 'AMD Ryzen 9 5900XT': '2024-07',
  'Ryzen 7 5800X3D': '2022-04',  'AMD Ryzen 5 5600X3D': '2023-07',
  'Ryzen 7 5800X': '2020-11', 'Ryzen 7 5700X': '2022-04', 'Ryzen 5 5600X': '2020-11', 'Ryzen 5 5600': '2022-04', 'Ryzen 5 5500': '2022-04',
  'Ryzen 5 5600G': '2021-08', 'Ryzen 7 5700G': '2021-08',
  'Ryzen 9 3950X': '2019-11', 'Ryzen 9 3900X': '2019-07', 'Ryzen 7 3700X': '2019-07',
  'Ryzen 5 3600X': '2019-07', 'Ryzen 5 3600': '2019-07', 'AMD Ryzen 5 3600XT': '2020-07', 'AMD Ryzen 7 3800XT': '2020-07', 'AMD Ryzen 9 3900XT': '2020-07',
  'Ryzen 3 3300X': '2020-04', 'Ryzen 3 3100': '2020-04', 'AMD Ryzen 5 3500X': '2019-11',
  'Ryzen 7 2700X': '2018-04', 'Ryzen 7 2700': '2018-04', 'Ryzen 5 2600X': '2018-04', 'Ryzen 5 2600': '2018-04',
  'Ryzen 7 1800X': '2017-03', 'AMD Ryzen 7 1700X': '2017-03', 'Ryzen 7 1700': '2017-03',
  'Ryzen 5 1600X': '2017-04', 'Ryzen 5 1600': '2017-04', 'Ryzen 5 1500X': '2017-04', 'Ryzen 3 1200': '2017-07',
  'Ryzen 5 3400G': '2019-07',
  'Ryzen 7 8700G': '2024-01', 'Ryzen 5 8600G': '2024-01', 'Ryzen 7 8700F': '2024-04', 'Ryzen 5 8400F': '2024-04',
  'AMD Ryzen Threadripper 3990X': '2020-02', 'AMD Ryzen Threadripper 3970X': '2019-11', 'AMD Ryzen Threadripper 3960X': '2019-11',
  'AMD Ryzen Threadripper 2990WX': '2018-08', 'AMD Ryzen Threadripper 2950X': '2018-08',
  // ===== CPU · Intel 消费级 =====
  'Core Ultra 9 285K': '2024-10', 'Core Ultra 7 265K': '2024-10', 'Core Ultra 5 245K': '2024-10',
  'Intel Core Ultra 7 265KF': '2024-10', 'Intel Core Ultra 5 245KF': '2024-10',
  'Core Ultra 9 285': '2025-01', 'Intel Core Ultra 7 265': '2025-01', 'Intel Core Ultra 5 235': '2025-01',
  'Core i9-14900KS': '2024-03', 'Core i9-14900K': '2023-10', 'Intel Core i9-14900KF': '2023-10',
  'Core i9-14900': '2024-01', 'Intel Core i9-14900F': '2024-01',
  'Core i7-14700K': '2023-10', 'Intel Core i7-14700KF': '2023-10', 'Core i7-14700': '2024-01',
  'Core i5-14600K': '2023-10', 'Intel Core i5-14600KF': '2023-10',
  'Core i5-14400F': '2024-01', 'Core i5-14400': '2024-01', 'Intel Core i5-14500': '2024-01', 'Core i3-14100F': '2024-01', 'Intel Core i3-14100': '2024-01',
  'Core i9-13900KS': '2023-04', 'Core i9-13900K': '2022-10', 'Intel Core i9-13900KF': '2022-10',
  'Core i9-13900': '2023-01', 'Intel Core i9-13900F': '2023-01',
  'Core i7-13700K': '2022-10', 'Intel Core i7-13700KF': '2022-10', 'Core i7-13700': '2023-01', 'Core i7-13700F': '2023-01',
  'Core i5-13600K': '2022-10', 'Intel Core i5-13600KF': '2022-10', 'Core i5-13500': '2023-01',
  'Core i5-13400': '2023-01', 'Core i5-13400F': '2023-01',
  'Core i3-13100F': '2023-01', 'Core i3-13100': '2023-01',
  'Core i9-12900K': '2021-11', 'Core i9-12900KS': '2022-04',
  'Core i7-12700K': '2021-11', 'Intel Core i7-12700KF': '2021-11', 'Core i7-12700': '2022-01', 'Core i7-12700F': '2022-01',
  'Core i5-12600K': '2021-11', 'Intel Core i5-12600KF': '2021-11', 'Core i5-12600': '2022-01',
  'Core i5-12400': '2022-01', 'Core i5-12400F': '2022-01', 'Core i5-12490F': '2022-01',
  'Intel Core i3-12300': '2022-01', 'Core i3-12100': '2022-01', 'Core i3-12100F': '2022-01',
  'Core i9-11900K': '2021-03', 'Intel Core i9-11900F': '2021-03', 'Core i7-11700K': '2021-03', 'Intel Core i7-11700F': '2021-03',
  'Core i5-11600K': '2021-03', 'Intel Core i5-11600KF': '2021-03', 'Core i5-11600': '2021-03', 'Core i5-11400F': '2021-03', 'Core i5-11400': '2021-03', 'Intel Core i5-11500': '2021-03',
  'Core i9-10900K': '2020-05', 'Core i9-10900': '2020-05', 'Intel Core i9-10900F': '2020-05', 'Core i9-10850K': '2020-07',
  'Core i7-10700K': '2020-05', 'Intel Core i7-10700KF': '2020-05', 'Core i7-10700': '2020-05', 'Intel Core i7-10700F': '2020-05',
  'Core i5-10600K': '2020-05', 'Intel Core i5-10600KF': '2020-05', 'Intel Core i5-10500': '2020-05',
  'Core i5-10400F': '2020-05', 'Core i5-10400': '2020-05', 'Core i3-10100F': '2020-04', 'Core i3-10100': '2020-04',
  'Intel Core i3-10320': '2020-04', 'Intel Core i3-10300': '2020-04',
  'Core i9-9900K': '2018-10', 'Intel Core i9-9900KS': '2019-10',
  'Core i7-9700K': '2018-10', 'Core i7-9700': '2019-01', 'Intel Core i7-9700F': '2019-01',
  'Core i5-9600K': '2018-10', 'Intel Core i5-9600KF': '2019-01', 'Intel Core i5-9500': '2019-01',
  'Core i5-9400F': '2019-01', 'Core i3-9100F': '2019-01', 'Intel Core i3-9100': '2019-01', 'Intel Core i3-9350K': '2019-01',
  'Intel Core i9-9980XE': '2018-10', 'Intel Core i9-9940X': '2018-10', 'Intel Core i9-9920X': '2018-10', 'Intel Core i9-9900X': '2018-10',
  'Core i7-8700K': '2017-10', 'Core i7-8700': '2017-10', 'Intel Core i7-8086K': '2018-06',
  'Core i5-8600K': '2017-10', 'Intel Core i5-8600': '2017-10', 'Core i5-8500': '2017-10', 'Core i5-8400': '2017-10',
  'Intel Core i3-8350K': '2017-10', 'Core i3-8100': '2017-10',
  'Core i7-7700K': '2017-01', 'Core i7-7700': '2017-01', 'Core i5-7600K': '2017-01', 'Core i3-7100': '2017-01',
  'Intel Core i7-7800X': '2017-06', 'Intel Core i9-7900X': '2017-06',
  'Core i7-6700K': '2015-08', 'Core i5-6600K': '2015-08', 'Core i5-6500': '2015-08', 'Core i3-6100': '2015-08',
  'Core i7-4790K': '2014-05', 'Core i7-4770K': '2013-06', 'Core i5-4590': '2014-05', 'Core i3-4170': '2015-08',
  'Intel Core i9-10980XE': '2019-11', 'Intel Core i9-10940X': '2019-11', 'Intel Core i9-10920X': '2019-11', 'Intel Core i9-10900X': '2019-11',
  // ===== CPU · Xeon / EPYC（按家族代际首发月） =====
  'Xeon E3-1220 v3': '2013-06', 'Xeon E3-1230 v3': '2013-06', 'Xeon E3-1270 v3': '2013-06', 'Xeon E3-1280 v3': '2013-06', 'Intel Xeon E3-1231 v3': '2014-05',
  'Xeon E5-1650 v3': '2014-09', 'Xeon E5-2620 v3': '2014-09', 'Xeon E5-2630 v3': '2014-09', 'Xeon E5-2630L v3': '2014-09', 'Xeon E5-2640 v3': '2014-09',
  'Xeon E5-2650 v3': '2014-09', 'Xeon E5-2650L v3': '2014-09', 'Xeon E5-2660 v3': '2014-09', 'Xeon E5-2678 v3': '2014-09',
  'Xeon E5-2680 v3': '2014-09', 'Xeon E5-2690 v3': '2014-09', 'Xeon E5-2696 v3': '2014-09', 'Xeon E5-2697 v3': '2014-09', 'Xeon E5-2698 v3': '2014-09', 'Xeon E5-2699 v3': '2014-09',
  'Xeon E5-1680 v4': '2016-03', 'Xeon E5-2620 v4': '2016-03', 'Xeon E5-2630 v4': '2016-03', 'Intel Xeon E5-2640 v2': '2013-09',
  'Xeon E5-2650 v4': '2016-03', 'Xeon E5-2660 v4': '2016-03', 'Xeon E5-2680 v4': '2016-03', 'Xeon E5-2690 v4': '2016-03',
  'Xeon E5-2696 v4': '2016-03', 'Xeon E5-2697 v4': '2016-03', 'Xeon E5-2698 v4': '2016-03', 'Xeon E5-2699 v4': '2016-03',
  'Intel Xeon E5-2670': '2012-03', 'Intel Xeon E5-2680 v2': '2013-09', 'Intel Xeon E5-2650 v2': '2013-09', 'Intel Xeon E5-2630 v2': '2013-09',
  'Intel Xeon E5-2690 v2': '2013-09',
  'Xeon W-2145': '2017-07', 'Xeon W-3235': '2019-06', 'Xeon W-3245': '2019-06', 'Intel Xeon W-2295': '2019-06',
  'Intel Xeon Platinum 8160': '2017-07', 'Intel Xeon Platinum 8280': '2019-04', 'Intel Xeon Platinum 8260': '2019-04', 'Intel Xeon Platinum 8380': '2021-04',
  'Intel Xeon Gold 6148': '2017-07', 'Intel Xeon Gold 6154': '2017-07', 'Intel Xeon Gold 6132': '2017-07', 'Intel Xeon Gold 5118': '2017-07',
  'Intel Xeon Gold 5218': '2019-04', 'Intel Xeon Gold 6230R': '2020-02', 'Intel Xeon Gold 6226R': '2020-02',
  'Intel Xeon Gold 6242R': '2020-02', 'Intel Xeon Gold 6248R': '2020-02',
  'Intel Xeon Gold 6330': '2021-04', 'Intel Xeon Gold 6348': '2021-04', 'Intel Xeon Gold 5318Y': '2021-04',
  'Intel Xeon Silver 4110': '2017-07', 'Intel Xeon Silver 4114': '2017-07', 'Intel Xeon Silver 4210': '2019-04', 'Intel Xeon Silver 4214': '2019-04', 'Intel Xeon Silver 4310': '2021-04',
  'AMD EPYC 7742': '2019-08', 'AMD EPYC 7502': '2019-08', 'AMD EPYC 7452': '2019-08', 'AMD EPYC 7642': '2019-08',
  'AMD EPYC 7702P': '2019-08', 'AMD EPYC 7302': '2019-08',
  'AMD EPYC 7763': '2021-03', 'AMD EPYC 7543P': '2021-03', 'AMD EPYC 7443P': '2021-03', 'AMD EPYC 7313P': '2021-03',
  // ===== GPU · GeForce 主线 =====
  'GeForce RTX 5090': '2025-01', 'GeForce RTX 5090D': '2025-01', 'GeForce RTX 5080': '2025-01',
  'GeForce RTX 5070 Ti': '2025-02', 'GeForce RTX 5070': '2025-03',
  'GeForce RTX 5060 Ti 16GB': '2025-04', 'GeForce RTX 5060 Ti 8GB': '2025-04', 'GeForce RTX 5060': '2025-05', 'GeForce RTX 5050': '2025-07',
  'GeForce RTX 4090': '2022-10', 'GeForce RTX 4090D': '2024-01', 'GeForce RTX 4080': '2022-11',
  'GeForce RTX 4080 Super': '2024-01', 'GeForce RTX 4070 Ti Super': '2024-01', 'GeForce RTX 4070 Super': '2024-01',
  'GeForce RTX 4070 Ti': '2023-01', 'GeForce RTX 4070': '2023-04',
  'GeForce RTX 4060 Ti': '2023-05', 'GeForce RTX 4060 Ti 16GB': '2023-07', 'GeForce RTX 4060': '2023-06',
  'GeForce RTX 3090': '2020-09', 'GeForce RTX 3090 Ti': '2022-03', 'GeForce RTX 3080': '2020-09',
  'GeForce RTX 3080 Ti': '2021-06', 'GeForce RTX 3080 12GB': '2022-01',
  'GeForce RTX 3070 Ti': '2022-06', 'GeForce RTX 3070': '2020-10',
  'GeForce RTX 3060 Ti': '2020-12', 'GeForce RTX 3060': '2021-02', 'GeForce RTX 3060 12GB': '2021-02', 'GeForce RTX 3060 8GB': '2022-12',
  'GeForce RTX 3050 8GB': '2022-01', 'GeForce RTX 3050 6GB': '2024-02',
  'GeForce RTX 2080 Ti': '2018-09', 'GeForce RTX 2080 Super': '2019-07', 'GeForce RTX 2080': '2018-09',
  'GeForce RTX 2070 Super': '2019-07', 'GeForce RTX 2070': '2018-10',
  'GeForce RTX 2060 Super': '2019-07', 'GeForce RTX 2060': '2019-01', 'GeForce RTX 2060 12GB': '2021-12',
  'GeForce GTX 1660 Ti': '2019-02', 'GeForce GTX 1660 Super': '2019-10', 'GeForce GTX 1660': '2019-04',
  'GeForce GTX 1650': '2019-04', 'GeForce GTX 1650 Super': '2019-11', 'GeForce GTX 1630': '2022-06',
  'GeForce GTX 1080 Ti': '2017-03', 'GeForce GTX 1080': '2016-05', 'GeForce GTX 1070 Ti': '2017-11', 'GeForce GTX 1070': '2016-06',
  'GeForce GTX 1060': '2016-07', 'GeForce GTX 1060 3GB': '2016-08',
  'GeForce GTX 1050 Ti': '2016-10', 'GeForce GTX 1050': '2016-10', 'GeForce GTX 1050 3GB': '2018-05',
  'GeForce GTX 980 Ti': '2015-06', 'GeForce GTX 980': '2014-09', 'GeForce GTX 970': '2014-09', 'GeForce GTX 960': '2015-01', 'GeForce GTX 950': '2015-08',
  'GeForce GTX 780 Ti': '2013-11', 'GeForce GTX 780': '2013-05', 'GeForce GTX 770': '2013-05', 'GeForce GTX 760': '2013-06',
  'GeForce GTX 680': '2012-03', 'GeForce GTX 670': '2012-05', 'GeForce GTX 660 Ti': '2012-08', 'GeForce GTX 660': '2012-09',
  'GeForce GTX 750 Ti': '2014-02', 'GeForce GTX 750': '2014-02', 'GeForce GTX 650 Ti': '2012-10', 'GeForce GT 730': '2014-03', 'GeForce GT 1030': '2017-05',
  'NVIDIA TITAN Xp': '2017-04', 'NVIDIA TITAN X': '2016-08', 'GeForce GTX TITAN X': '2015-03',
  'GeForce GTX TITAN Black': '2014-02', 'GeForce GTX TITAN Z': '2014-04', 'GeForce GTX Titan': '2013-02', 'TITAN RTX': '2018-12',
  // ===== GPU · AMD Radeon =====
  'Radeon RX 9070 XT': '2025-03', 'Radeon RX 9070': '2025-03', 'Radeon RX 9060 XT 16GB': '2025-06', 'Radeon RX 9060 XT 8GB': '2025-06',
  'Radeon RX 7900 XTX': '2022-12', 'Radeon RX 7900 XT': '2022-12', 
  'Radeon RX 7800 XT': '2023-09', 'Radeon RX 7700 XT': '2023-09', 'Radeon RX 7600': '2023-05', 'Radeon RX 7600 XT': '2024-01',
  'Radeon RX 6950 XT': '2022-05', 'Radeon RX 6900 XT': '2020-12', 'Radeon RX 6800 XT': '2020-12', 'Radeon RX 6800': '2020-12',
  'Radeon RX 6750 XT': '2022-03', 'Radeon RX 6750 GRE 10GB': '2023-10', 'Radeon RX 6700 XT': '2021-03', 'Radeon RX 6700': '2021-03',
  'Radeon RX 6650 XT': '2022-05', 'Radeon RX 6600 XT': '2021-08', 'Radeon RX 6600': '2021-10',
  'Radeon RX 6500 XT': '2022-01', 'Radeon RX 6400': '2022-04',
  'Radeon RX 5700 XT': '2019-07', 'Radeon RX 5700': '2019-07', 'Radeon RX 5600 XT': '2020-01', 'Radeon RX 5500 XT': '2019-12',
  'Radeon RX 590': '2018-11', 'Radeon RX 580': '2017-04', 'Radeon RX 570': '2017-04', 'Radeon RX 560': '2017-04', 'Radeon RX 550': '2017-04',
  'Radeon RX 480': '2016-06', 'Radeon RX 460': '2016-08',
  'Radeon RX Vega 64': '2017-08', 'Radeon RX Vega 56': '2017-08',
  'Radeon VII': '2019-02',
  'Radeon R9 Fury X': '2015-06', 'Radeon R9 390X': '2015-06', 'Radeon R9 380': '2015-06', 'Radeon R9 380X': '2015-10',
  'Radeon R9 290X': '2013-10', 'Radeon R9 290': '2013-11', 'Radeon R9 280X': '2013-10', 'Radeon R9 270X': '2013-10',
  // ===== GPU · Intel Arc =====
  'Arc B580': '2024-12', 'Arc B570': '2025-01', 'Arc A770': '2022-10', 'Arc A750': '2022-10', 'Arc A580': '2022-11', 'Arc A380': '2022-06',
  // ===== GPU · 专业 / 数据中心（家族首发月） =====
  'Tesla K20m': '2012-11', 'Tesla K40c': '2013-11', 'Tesla M40': '2015-11',
  'Tesla P100-PCIE-16GB': '2016-04', 'Tesla P4': '2016-09', 'Tesla P40': '2016-09',
  'Tesla V100-PCIE-16GB': '2017-06', 'Tesla V100-SXM2-16GB': '2017-06', 'Tesla T4': '2018-09',
  'NVIDIA A10': '2021-04', 'NVIDIA A40': '2020-11', 
  'RTX A5000': '2021-04', 'RTX A6000': '2020-12', 'RTX A4000': '2021-04', 'RTX A2000': '2021-10',
  'RTX 6000 Ada Generation': '2022-12',
  'Quadro P6000': '2016-10', 'Quadro P5000': '2016-10', 'Quadro P4000': '2016-10',
  'Quadro P2200': '2017-02', 'Quadro P2000': '2017-02', 'Quadro P1000': '2017-02',
  'Quadro M5000': '2015-08', 'Quadro M4000': '2015-08',
  'Quadro RTX 8000': '2018-10', 'Quadro RTX 6000': '2018-10', 'Quadro RTX 5000': '2018-11', 'Quadro RTX 4000': '2018-11',
  'CMP 30HX': '2021-06', 'CMP 40HX': '2021-06',
   'Radeon PRO W6800': '2021-06', 'Radeon Pro WX 9100': '2017-07',
  // ===== 内存（规格档首发） =====
  'DDR5-4800': '2021-10', 'DDR5-5600': '2022-01', 'DDR5-6000': '2022-04', 'DDR5-6400': '2022-10',
  'DDR5-7200': '2023-06', 'DDR5-7600': '2023-10', 'DDR5-8400': '2024-10',
  'DDR4-2133': '2014-06', 'DDR4-2400': '2015-08', 'DDR4-2666': '2016-03', 'DDR4-2933': '2017-05',
  'DDR4-3200': '2017-06', 'DDR4-3600': '2018-05', 'DDR4-4800': '2020-08',
  'DDR3-1600': '2011-01', 'DDR3-1333': '2008-11',
  'LPDDR5X-8533': '2023-10',
  // ===== 硬盘 · SSD（零售上市月） =====
  '三星 9100 Pro': '2025-09', '三星 990 Pro': '2022-12', '三星 980 Pro': '2021-03', '三星 990 EVO': '2024-02',
  '三星 990 EVO Plus': '2024-10', '三星 970 EVO Plus': '2019-05', '三星 970 EVO': '2018-05', '三星 970 PRO': '2018-05',
  '三星 980': '2021-03', '三星 960 Pro': '2016-10', '三星 960 EVO': '2016-10',
  '三星 870 EVO': '2021-03', '三星 860 EVO': '2017-12', '三星 860 QVO': '2018-12',
  '英睿达 T705': '2024-08', '英睿达 T500': '2024-02', '英睿达 P3 Plus': '2023-02', '英睿达 P3': '2022-06',
  '英睿达 P5 Plus': '2022-10', '英睿达 P5': '2020-04', '英睿达 MX500': '2018-01',
  'WD 黑盘 SN850X': '2022-08', 'WD 黑盘 SN850': '2021-02', 'WD 黑盘 SN770': '2022-03', 'WD 黑盘 SN7100': '2024-10',
  'WD 蓝盘 SN580': '2024-03', 'WD 蓝盘 SN570': '2021-02', 'WD 黑盘 SN750': '2019-03',
  '致态 TiPlus7100': '2023-03', '致态 TiPlus5000': '2021-07', '致态 TiPro7000': '2021-12', '致态 Ti600': '2023-07',
  '金士顿 KC3000': '2022-04', '金士顿 KC2500': '2020-09', '金士顿 KC600': '2020-04',
  '希捷 FireCuda 530': '2021-08', '希捷 FireCuda 520': '2020-06',
  '雷克沙 NM790': '2023-09', '威刚 XPG SX8200 Pro': '2019-04', 'Intel 660p': '2018-08',
};

// 校验键名与条目精确匹配
const sb = { window: {} };
vm.runInNewContext(fs.readFileSync(new URL('../../data.js', import.meta.url), 'utf8'), sb);
const names = new Set();
for (const c in sb.window.LADDERS) for (const i of sb.window.LADDERS[c].items) names.add(i.name);
const bad = Object.keys(YM).filter(k => !names.has(k));
if (bad.length) { console.log('!! 键名不匹配: ' + bad.join(' | ')); process.exit(1); }

const have = sb.window.ITEM_YM || {};
const dup = Object.keys(YM).filter(k => have[k] && have[k] !== YM[k] && !OVERRIDE.has(k));
if (dup.length) { console.log('!! 与现有值冲突: ' + dup.map(k => k + '(' + have[k] + '→' + YM[k] + ')').join(' | ')); process.exit(1); }

const addN = Object.keys(YM).length;
console.log(`将新增 ${addN} 条发布月（当前已有 ${Object.keys(have).length} 条）`);
if (!WRITE) { console.log('dry-run 未写盘'); process.exit(0); }

// 注入：追加到 data.js 的 ITEM_YM 块（以 ^}; 结束）之后，Object.assign 方式覆盖旧值
const src = fs.readFileSync(new URL('../../data.js', import.meta.url), 'utf8');
const anchor = src.indexOf('window.ITEM_YM = {');
if (anchor < 0) { console.log('!! 未找到 ITEM_YM 定义'); process.exit(1); }
const closeRe = /^\};/gm;
closeRe.lastIndex = anchor;
const closeIdx = closeRe.exec(src);
if (!closeIdx) { console.log('!! 未找到 ITEM_YM 块结束'); process.exit(1); }
const lineEnd = src.indexOf('\n', closeIdx.index);
const block = `\nObject.assign(window.ITEM_YM, ${JSON.stringify(YM)});`;
const out = src.slice(0, lineEnd) + block + src.slice(lineEnd);
fs.writeFileSync(new URL('../../data.js', import.meta.url), out);
console.log('已写入 ✓（ITEM_YM 块结束行 ' + (src.slice(0, lineEnd).split('\n').length) + ' 之后）');
