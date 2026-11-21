// cpuzz · 验机规则库
// 每个榜一类检查项；SPECIAL 按型号名正则追加针对性提醒（这些是规格事实，不会随行情变化而失效）。
// 字段说明：
//   tool —— 用什么工具看
//   ok   —— 正常是什么样子
//   bad  —— 什么信号算异常
//   risk —— high / mid / low，该项出问题的代价

window.CHECKS = {
  cpu: [
    { title: '核对型号全名', tool: 'CPU-Z → CPU 页 Name', ok: '与本页型号逐字一致（含 v3/v4、F/K、EE、L 等后缀）', bad: '与卖家描述或实物标签不符 —— 直接排除，不要听「都差不多」', risk: 'high' },
    { title: '核对核心与线程数', tool: 'CPU-Z → CPU 页', ok: '与本页「核心/线程」完全相符', bad: '核心数对不上基本可判定为改标或坏件', risk: 'high' },
    { title: '识别 ES / QS 工程样品', tool: 'CPU-Z → CPU 页 Name 后缀', ok: '正式版无 ES / QS / Engineering Sample 字样', bad: 'ES 片 PCIe 通道有绕行，延迟与兼容性都有坑，寿命也不保证', risk: 'high' },
    { title: '识别节能（L）版本', tool: 'CPU-Z → 频率 / 型号后缀', ok: '全核频率与标称接近', bad: 'L 结尾的低功耗版全核频率明显上不去，同核心数性能可能只有标准版六七成', risk: 'high' },
    { title: '核对内存通道与频率', tool: 'CPU-Z → Memory / SPD 页', ok: '双通道且频率与标称一致', bad: '单通道会让 CPU 多核性能掉一大截；DDR3 板插 DDR4 根本不点不亮', risk: 'high' },
    { title: '跑分自检', tool: '本站榜单对照 / SuperBench', ok: '实测分值落在本站该型号的区间内', bad: '明显偏低说明有降频、坏核或虚标', risk: 'mid' },
    { title: '全核稳定性烤机 30 分钟', tool: 'Prime95 / OCCT', ok: '频率不下降、不报错', bad: '烤机中掉频或报错，典型是硅脂干涸、供电不稳或体质差', risk: 'mid' },
    { title: '主板与 BIOS 匹配', tool: '主板 BIOS 版本号', ok: 'BIOS 版本支持该 CPU 且已更新到较新版本', bad: '老 BIOS 不支持该型号，或魔改 BIOS 刷失败变砖', risk: 'mid' },
    { title: '散热与硅脂状态', tool: '开盖目视 / 压力测试温度', ok: '硅脂未干、散热盖无磨损、满载温度正常', bad: '散热盖被磨掉、硅脂结壳，是典型拆机件特征', risk: 'low' },
    { title: '电压与降频余量', tool: 'HWiNFO 监控电压与频率', ok: '全核负载下频率稳定不掉', bad: '默频就大幅降频，体质差或散热压不住', risk: 'low' },
  ],
  gpu: [
    { title: '核对显卡型号全名', tool: 'GPU-Z → Product Name', ok: '与本页型号一致（含 Ti / Super / V2 / 显存容量后缀）', bad: '型号相近但实为阉割版，或干脆是改标卡', risk: 'high' },
    { title: '核对显存容量与位宽', tool: 'GPU-Z → Memory', ok: '容量、位宽、显存类型与标称一致', bad: '二手显卡最容易出问题的地方：改颗粒虚标显存，或显存已损坏', risk: 'high' },
    { title: '识别矿卡', tool: 'GPU-Z → 核心信息 / 传感器', ok: '核心温度墙、显存温度墙为正常值，无异常高频下限', bad: '矿卡常表现为满载核心温度压不住、显存温度墙异常、风扇曲线怪异', risk: 'high' },
    { title: '识别魔改卡', tool: 'GPU-Z → Bus Interface / 输出口', ok: 'PCIe 通道完整（x16）且有正常视频输出口', bad: '部分矿渣/计算卡 PCIe 通道被阉割、无输出口，需特殊驱动且系统可能认不出', risk: 'high' },
    { title: '核对 PCIe 通道', tool: 'GPU-Z → Bus Interface', ok: 'x16 @ PCIe 4.0/3.0', bad: 'x8 / PCIe 1.1 会被带宽卡住，4K 输出会掉帧', risk: 'mid' },
    { title: '烤机看温度墙', tool: 'GPU-Z → Sensors 传感器页', ok: '满载核心与显存温度稳定在温度墙之下', bad: '触碰温度墙说明散热老化或硅脂该换了', risk: 'mid' },
    { title: '风扇与噪音', tool: '听 / GPU-Z 转速', ok: '转速曲线正常、无异响', bad: '轴承老化啸叫、缺油或风扇拆过，是矿渣高发问题', risk: 'low' },
    { title: '积灰与拆修痕迹', tool: '开盖目视 / 螺丝与导热垫', ok: '导热垫位置与原厂一致、无二次硅脂痕迹', bad: '多次拆修、导热垫缺失会导致掉频', risk: 'low' },
    { title: '供电接口与功耗', tool: '显卡供电接口 / 建议电源瓦数', ok: '接口数量与电源匹配', bad: '供电线混插不同品牌、不同针脚定义会烧卡', risk: 'mid' },
    { title: 'AI 算力卡专项', tool: '显存容量与带宽 / 框架支持', ok: '显存与带宽满足模型需求，支持所需精度', bad: '无显示输出需另配亮机卡；被动散热需外加风扇', risk: 'mid' },
  ],
  ram: [
    { title: '核对容量与条数', tool: 'CPU-Z → SPD / AIDA64 → Memory', ok: '与标称容量、条数一致', bad: '条数或容量对不上，可能是大容量颗粒虚标', risk: 'high' },
    { title: '核对频率与时序', tool: 'CPU-Z → SPD → Memory Timings', ok: '标称频率对应的一套完整时序', bad: '颗粒是低频颗粒刷标成高频，或时序被手动改过', risk: 'high' },
    { title: '确认 XMP / EXPO 已开启', tool: 'CPU-Z → Memory 时序', ok: 'BIOS 中开启后频率达到标称', bad: '没开 XMP 只跑在 JEDEC 基础频率，性能差一截', risk: 'high' },
    { title: '确认双通道', tool: 'CPU-Z → Channel #', ok: '双通道（Dual / Quad）', bad: '单通道会明显吃掉 CPU 多核性能，核显机器更致命', risk: 'high' },
    { title: '颗粒品牌与颗粒数', tool: 'CPU-Z → SPD → Manufacturer', ok: '颗粒品牌与时序匹配（海力士 C 颗粒配特定时序）', bad: '颗粒与标称不符，或混用了不同颗粒', risk: 'mid' },
    { title: '混插兼容性', tool: 'CPU-Z → SPD 对比', ok: '同型号同颗粒，或明确标注支持混插', bad: '不同颗粒/不同时序混插会降频甚至不亮', risk: 'mid' },
    { title: '内存压测', tool: 'MemTest86 / TestMem5', ok: '长时间无报错、无掉条', bad: '报错或随机重启，多为颗粒虚焊或不稳定超频', risk: 'mid' },
  ],
  disk: [
    { title: '核对实际容量', tool: 'CrystalDiskInfo → 容量', ok: '系统识别容量与标称一致（SSD / HDD 通用）', bad: '容量虚标是这一代最常见的改件手法；HDD 还要防固件伪装容量的假 Exos/HGST', risk: 'high' },
    { title: '查 SMART 通电时间与写入量', tool: 'CrystalDiskInfo → 电源信息次数', ok: '通电时间、写入量与使用年限相符', bad: '通电时间动辄几万小时却标新盘，是拆机盘；SSD 写入量巨大说明是数据中心退下的盘', risk: 'high' },
    { title: '健康度与坏块', tool: 'CrystalDiskInfo → 健康状态', ok: 'SSD 健康度 100% 或接近；HDD 的 05 / C5 / C6 原始值为 0', bad: 'SSD 健康度已掉说明闪存寿命到了；HDD 任一坏区项非 0 直接排除', risk: 'high' },
    { title: '主控与颗粒类型（SSD）', tool: 'CrystalDiskInfo → 控制器 / NAND 类型', ok: '主控颗粒与标称一致', bad: '标称 TLC 实际 QLC，或用低端主控冒充高端型号', risk: 'mid' },
    { title: '确认 CMR / SMR 记录方式（HDD）', tool: '型号查官方规格', ok: '用作 NAS / 频繁写入时必须 CMR（本榜机械盘均为 CMR）', bad: 'SMR 叠瓦盘当 NAS 盘用，写入掉速严重且 RAID 重建可能失败', risk: 'high' },
    { title: '实际读写速度', tool: 'CrystalDiskMark', ok: 'SSD 读写与标称吻合；HDD 7200 转顺序读约 180–280 MB/s', bad: 'SSD 远低于标称说明缓存耗尽后真实性能差；HDD 明显偏低可能是 SMR、盘面老化或 SATA 降速', risk: 'mid' },
    { title: '全盘读写与坏道扫描', tool: 'DiskGenius / HDD Tune / Victoria', ok: '无坏道、无读写错误，HDD 速度曲线平稳无锯齿', bad: '有坏道或重映射块暴增，果断放弃；HDD 曲线忽快忽慢是盘面/磁头物理问题', risk: 'mid' },
    { title: '是否企业盘 / 拆机盘', tool: 'CrystalDiskInfo → 型号命名规则', ok: '消费级零售盘，序列号与包装可核对', bad: '企业盘改标成消费盘，固件与保修都没有', risk: 'low' },
    { title: '异响与起停次数（HDD）', tool: '通电听声 / SMART → Load/Unload Cycles', ok: '寻道声规律、无异响；起停次数远低于额定 60 万次', bad: '咔哒咔哒的复位声是磁头/电路板故障前兆，随时可能挂', risk: 'mid' },
  ],
  mb: [
    { title: '核对主板型号与版本号', tool: '主板 BIOS 页 / 包装', ok: '型号与版本号（Rev）完整一致', bad: '电商常把同芯片组的廉价型号包装成旗舰卖，只看芯片组会看走眼', risk: 'high' },
    { title: 'BIOS 版本与 CPU 支持', tool: '开机画面 BIOS 版本', ok: 'BIOS 版本号较新且明确支持该 CPU', bad: '老 BIOS 不支持新 CPU，需要先刷 BIOS，而刷 BIOS 本身就有变砖风险', risk: 'high' },
    { title: '识别魔改 / 寨板 BIOS', tool: 'BIOS 界面修改信息', ok: '修改信息为原厂或知名改版作者标注', bad: '来历不明的改 BIOS 会屏蔽微码、限制内存或屏蔽 PCIe 通道', risk: 'high' },
    { title: 'VRM 供电与散热', tool: '目视 + 满载温度', ok: '供电模块有散热片、满载温度正常', bad: '无散热片的低端供电，长时间满载易降频甚至损坏', risk: 'mid' },
    { title: 'PCIe 通道拆分方式', tool: '主板规格 / BIOS 设置', ok: 'x16 槽能按说明拆分为 x8x8', bad: '某些老平台物理拆分但实际不拆分，插第二张卡会掉速', risk: 'mid' },
    { title: '内存插槽与通道', tool: '主板规格', ok: '4 槽 / 双通道，插法正确', bad: '插错槽位只有单通道，性能明显下降', risk: 'mid' },
    { title: 'M.2 数量与速率', tool: '主板规格', ok: 'M.2 数量与标称速率符合（注意 CPU 直连与 PCH 通道差异）', bad: '标称数量虚标，或速率只有一半是常见缩水点', risk: 'mid' },
    { title: '网卡 / 无线 / 音频芯片型号', tool: '设备管理器', ok: '与规格一致', bad: '无线网卡型号缩水是常见操作', risk: 'low' },
  ],
  ai: [
    { title: '显存容量（决定能跑多大模型）', tool: 'nvidia-smi / 设备管理器', ok: '容量与标称一致，是选型第一指标', bad: '虚标显存是这类卡的高发问题，且算力卡价格随显存暴涨，虚标直接损失几千到上万', risk: 'high' },
    { title: '显存类型与带宽', tool: 'GPU-Z → Memory', ok: '类型与位宽对应标称带宽', bad: '标称大带宽实为窄位宽或改颗粒，推理速度直接腰斩', risk: 'high' },
    { title: '支持的计算精度', tool: 'nvidia-smi / 官方规格', ok: '支持 FP16 / BF16 / FP8 / INT8 中你需要的精度', bad: '老卡不支持 FP8 或 BF16，跑量化模型效率显著变差', risk: 'high' },
    { title: '是否有视频输出', tool: 'GPU-Z → 输出口', ok: '需要接显示器则必须有输出口', bad: '纯计算卡多数无输出口，必须另配亮机卡，预算要算进去', risk: 'mid' },
    { title: '散热形式与噪音', tool: '涡轮风扇 / 被动散热', ok: '涡轮卡带导风罩、噪音在可接受范围', bad: '被动散热必须外加涡轮或水冷，否则温度墙直接限频', risk: 'mid' },
    { title: '矿卡成色与保修', tool: 'SMART / 卖家承诺', ok: '成色新、有正规保修', bad: '这类卡的价值完全在显存上，矿卡成色差意味着显存随时可能挂', risk: 'high' },
    { title: '推理框架兼容性', tool: '框架官方支持列表', ok: '在支持列表内，驱动版本匹配', bad: '魔改卡需要社区驱动，CUDA 版本不匹配会装不上', risk: 'mid' },
  ],
};

// 特定型号的针对性提醒 —— 命中即追加到清单顶部
window.CHECK_SPECIAL = [
  { cat: 'cpu', re: /E5-\d{4}L\b/i, level: 'high', tip: 'L 结尾的节能版：全核频率上不去，同核心数性能只有标准版六七成，标称 TDP 低不代表性能低但也绝不能按标准版算。' },
  { cat: 'cpu', re: /\bES\b|Engineering/i, level: 'high', tip: 'ES / QS 工程样品：PCIe 通道绕行，延迟与兼容性有坑，寿命与稳定性都没有保证，二手价格要按残值算。' },
  { cat: 'cpu', re: /v3\b/i, level: 'mid', tip: 'Haswell-EP（v3）：主板多为 X99 / X79，注意只支持 DDR3 的版本硬插本型号会直接报错 55。' },
  { cat: 'cpu', re: /v4\b/i, level: 'mid', tip: 'Broadwell-EP（v4）：兼容 C612 主板；用只支持 DDR3 的 X99 板时必须搭配 DDR3 版主板，混插不亮。' },
  { cat: 'cpu', re: /E5-26\d\d v3/i, level: 'mid', tip: '同代最常见的洋垃圾型号，主板与内存才是成本大头 —— 板 U 守恒，U 便宜但能喂饱它的板不便宜。' },
  { cat: 'cpu', re: /Xeon W-|W-\d{4}/i, level: 'mid', tip: 'W 系列工作站至强：单路多核强，但功耗与散热要求高，入门机箱与电源扛不住。' },

  { cat: 'gpu', re: /30HX|40HX/i, level: 'high', tip: '矿渣魔改卡：需屏蔽/替换驱动才能识别，PCIe 通道被阉割（40HX 仅 PCIe 1.1 x16），无视频输出，接显示器必须另配卡。' },
  { cat: 'gpu', re: /170HX/i, level: 'high', tip: '170HX 矿渣：靠开源项目解锁算力后价值暴涨，但驱动是社区方案、几乎没有售后，出问题只能自己修，二手价已含极大溢价。' },
  { cat: 'gpu', re: /P106/i, level: 'high', tip: 'P106 魔改卡：无输出口、需改驱动，与 1060 性能接近但价格体系完全不同，属于典型的「懂的人抢、不懂的人挨刀」。' },
  { cat: 'gpu', re: /BC160/i, level: 'high', tip: 'BC160 是 RX 5700 的专业挖矿版：无显示输出，需魔改驱动、涡轮散热噪音大、兼容性有问题。' },
  { cat: 'gpu', re: /Mi50/i, level: 'high', tip: 'Mi50 是 Radeon 7 的专业挖矿版：无自带散热，必须外加涡轮或 3D 打印风道，噪音与温度都难做。' },
  { cat: 'gpu', re: /Tesla|V100|P4\b/i, level: 'high', tip: 'Tesla 计算卡：无显示输出（少数有），散热为被动式必须外加风扇，且多卡互联需转接板，注意 PCIe 通道完整性。' },
  { cat: 'gpu', re: /Quadro|RTX A\d{4}|A100|A30|L40|H20|MI\d{3}/i, level: 'mid', tip: '专业 / 数据中心卡：算力与显存是优势，但没有显示输出、消费级驱动支持有限，多数需要容器或特定框架。' },
  { cat: 'gpu', re: /3080|3090|3060 12|4070 Ti? Super|4080/i, level: 'mid', tip: '大显存的 N 卡在 AI 算力需求下已脱离游戏卡定价逻辑，价格要按「显存够不够跑模型」来估，不是按游戏性能。' },

  { cat: 'disk', re: /^\d+TB|^\d{3,4}G/i, level: 'mid', tip: '大容量盘的通电时间与写入量是重点 —— 二手大容量 SSD 里，数据中心退下的盘占比很高。' },
  { cat: 'ram', re: /DDR3/i, level: 'mid', tip: 'DDR3 平台：8G×2 双通道百元出头，是当前捡垃圾性价比最高的角落；注意 1600 与 1866 不可混插到同一板的不同规格槽位（除非板子支持）。' },
  { cat: 'ram', re: /RDIMM/i, level: 'high', tip: 'RDIMM 带注册缓冲（register），与普通 UDIMM 机械上就不同（缺口位置不一样），不能混插 —— Intel 官方明确 RDIMM/UDIMM 混用会导致 Fatal Error 停机。且消费级主板（LGA1150/LGA1700/AM4/AM5）一律不支持 RDIMM，只有 X99 / C612 / LGA3647 这类服务器平台能用。二手价通常比同容量 UDIMM 贵 20%–40%（社区经验）。' },
  { cat: 'ram', re: /DDR3.*RDIMM/i, level: 'high', tip: 'DDR3 RDIMM 配的是 Xeon E5 v1/v2（官方上限 1600 / 1866），不是 v3/v4 —— Haswell-EP（v3）起只支持 DDR4。看到标着「支持 E5-26xx v3」的 DDR3 板要警惕：那多半是把 v1/v2 改标成了 v3 的型号，实际频率上限仍是 1600/1866。' },
  { cat: 'ram', re: /DDR3-2133.*RDIMM/i, level: 'mid', tip: 'DDR3-2133 RDIMM 没有任何一代 Xeon 官方支持（v1 上限 1600、v2 上限 1866），属超频档，需主板 BIOS 手动放开且看内存体质。二手价按 OC 溢价算，别按标准条估价。' },
  { cat: 'ram', re: /DDR4.*RDIMM/i, level: 'mid', tip: 'Haswell-EP（E5 v3/v4）已取消 UDIMM 支持，只能配 RDIMM / LRDIMM。E5 v4 跑 DDR4-2400 只在 1DPC 下成立：插满 8 条会降到 2133，3DPC 直接掉到 1600。' },
  { cat: 'ram', re: /ECC UDIMM/i, level: 'low', tip: 'ECC UDIMM 不比同频普通 UDIMM 降频 —— 两者共用同一套频率档。真正决定频率的是 DPC 数量与电压档（1.35V DDR3L vs 普通 1.5V）。想在消费级平台上用 ECC UDIMM，X99 板是少数支持的选择。' },
  { cat: 'mb', re: /X99|X79|C612/i, level: 'high', tip: 'X99 / X79 / C612 是洋垃圾主板主力：分正规品牌、寨板、纯魔改三类。寨板 VRM 与内存稳定性差；魔改板要确认 BIOS 修改信息，乱刷会变砖。' },
  { cat: 'mb', re: /X99-4MT|MR9S|PR9|MR9A/i, level: 'high', tip: '魔改板（PCB 改 LGA2011-3 插槽 + 定制 BIOS）：LGA1150 芯片组原生只有 PCIe 2.0，标称的「PCIe 3.0 x16」实际多走 2.0 通道或经桥接降速，带宽与延迟远逊原生 X99；内存也只有双通道、跑不了四通道，RDIMM 与 ECC 纠错也基本不支持。买前务必确认 PCIe 实际速率与通道数。' },
  { cat: 'mb', re: /X99|X79|C612/i, level: 'mid', tip: '原生 X99 / X79 / C612 的关键在多卡：X99 与 X79 平台有 40-lane CPU，可插满多条 x16 跑四路 SLI，但插满时各槽会共享降速（x16+x8×6），别按标称的满速算。X79 是 LGA2011 一代，只支持 Xeon E5 v1/v2，上 v3/v4 会不亮机。' },
  { cat: 'mb', re: /X99-4MF|TF|AD3/i, level: 'mid', tip: '注意 DDR3 版与 DDR4 版要分清：标「限支持 DDR3 的 CPU」的板子配 v4 处理器可能因内存控制器不匹配而不亮机；华南 X99-TF 是唯一 DDR3/DDR4 双平台，但两代内存不可混插。' },
  { cat: 'mb', re: /\bB\d{3}/i, level: 'low', tip: 'B 系列比同代 Z 系列便宜不少，板载 PCIe / SATA / USB 扩展更少 —— 捡垃圾时 B450、B550 是性价比主力，配合二手 DDR4 或 DDR3 条子最省。' },
  { cat: 'mb', re: /H[67]\d{2}/i, level: 'mid', tip: 'H610 / H670 系列主板不带核显视频输出，搭配无核显 CPU（洋垃圾至强、F 后缀）时必须另配独立显卡。' },
];
