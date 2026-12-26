export interface StatItem {
  k: string;
  v: string;
}

export interface SkillItem {
  name: string;
  level: string;
}

export interface Player {
  id: number;
  name: string;
  passcode: string;
  hp?: number | null;
  stats: StatItem[] | Record<string, string> | null;
  public_status: string | null;
  inventory: string | null;
  secret_note: string | null;
  created_at?: string;
}

export interface LogEntry {
  id: number;
  player_name: string;
  action_text: string;
  gm_result: string | null;
  is_secret_action: boolean;
  is_public_result: boolean;
  status: 'pending' | 'resolved' | string;
  created_at: string;
}

export type MissionType = 'main' | 'side' | 'hidden' | 'survival';
export type MissionStatus = 'active' | 'completed' | 'failed';

export interface MissionItem {
  id: string;
  type: MissionType;
  title: string;
  description: string;
  reward: string;
  penalty: string;
  status: MissionStatus;
}

export interface ScenarioData {
  title: string;
  worldType: string;
  difficulty: string;
  timeLimit: string;
  location: string;
  background: string;
  missions: MissionItem[];
  updatedAt: string;
}

export interface PublicClearState {
  allBeforeId: number;
  announcementsBeforeId: number;
  hiddenIds: number[];
  updatedAt: string;
}

export type PlayerPresetKey = 'rookie' | 'melee' | 'psychic' | 'tech';

export const PLAYER_PRESETS: Record<PlayerPresetKey, { label: string; stats: StatItem[] }> = {
  rookie: {
    label: '新人轮回者（普通人类）',
    stats: [
      { k: '生命值', v: '100%' },
      { k: '体魄', v: '10' },
      { k: '速度', v: '10' },
      { k: '精神力', v: '10' },
      { k: '基因锁', v: '未开启' },
      { k: '传承', v: '无' },
      { k: '血统', v: '人类（0%）' },
      { k: '奖励点数', v: '1000 点' },
      { k: '支线剧情', v: '无' },
    ],
  },
  melee: {
    label: '资深近战强化（一阶基因锁）',
    stats: [
      { k: '生命值', v: '100%' },
      { k: '体魄', v: '35' },
      { k: '速度', v: '28' },
      { k: '精神力', v: '15' },
      { k: '基因锁', v: '第一阶' },
      { k: '传承', v: '内力强化' },
      { k: '血统', v: '低级血族（25%）' },
      { k: '奖励点数', v: '2500 点' },
      { k: '支线剧情', v: 'D级×1' },
    ],
  },
  psychic: {
    label: '精神力控制者（扫描/念动力）',
    stats: [
      { k: '生命值', v: '100%' },
      { k: '体魄', v: '12' },
      { k: '速度', v: '15' },
      { k: '精神力', v: '45' },
      { k: '基因锁', v: '第一阶（精神侧）' },
      { k: '传承', v: '精神力控制者' },
      { k: '血统', v: '人类（0%）' },
      { k: '奖励点数', v: '2000 点' },
      { k: '支线剧情', v: 'C级×1' },
    ],
  },
  tech: {
    label: '科技/枪械专家（机械改造）',
    stats: [
      { k: '生命值', v: '100%' },
      { k: '体魄', v: '18' },
      { k: '速度', v: '22' },
      { k: '精神力', v: '20' },
      { k: '基因锁', v: '未开启' },
      { k: '传承', v: '高斯枪械专精' },
      { k: '血统', v: '义体改造（30%）' },
      { k: '奖励点数', v: '1800 点' },
      { k: '支线剧情', v: 'D级×2' },
    ],
  },
};

export const MISSION_TYPE_LABELS: Record<MissionType, string> = {
  main: '主线任务',
  side: '支线任务',
  hidden: '特殊任务',
  survival: '生存倒计时',
};

export const MISSION_STATUS_LABELS: Record<MissionStatus, string> = {
  active: '进行中',
  completed: '已完成',
  failed: '已失败',
};

export const EMPTY_SCENARIO: ScenarioData = {
  title: '',
  worldType: '',
  difficulty: '',
  timeLimit: '',
  location: '',
  background: '',
  missions: [],
  updatedAt: '',
};

export const SCENARIO_TEMPLATES: { id: string; label: string; data: Omit<ScenarioData, 'updatedAt'> }[] = [
  {
    id: 'hive',
    label: '生化危机 · 蜂巢深渊',
    data: {
      title: '《生化危机Ⅰ · 蜂巢深渊》',
      worldType: '科技恐怖 / 密闭生存',
      difficulty: 'C+ 级',
      timeLimit: '6 小时（倒计时实时推进）',
      location: '浣熊市地下蜂巢 · B区列车站台',
      background:
        '保护伞公司位于浣熊市地底的超级生化实验室“蜂巢”发生T病毒泄露事故。人工智能“红后”启动最高级别封锁程序，释放神经毒气消灭了所有内部人员。\n\n你们作为特遣小队成员随雇佣兵一同进入蜂巢内部，必须在能源彻底切断、封锁大门永久闭合之前查明真相并逃出生天。注意：部分感染者与爬行者已突破隔离区。',
      missions: [
        {
          id: 'm-main-1',
          type: 'main',
          title: '活着逃出蜂巢',
          description: '在蜂巢防御系统彻底封锁前，护送或随队返回地面出口并存活至回归倒计时结束。',
          reward: '1000 奖励点数',
          penalty: '抹杀',
          status: 'active',
        },
        {
          id: 'm-side-1',
          type: 'side',
          title: '击杀变异舔食者',
          description: '在实验室区域彻底消灭至少一只经过T病毒强化的爬行者（舔食者）。',
          reward: '1500 奖励点数 + D级支线剧情×1',
          penalty: '无',
          status: 'active',
        },
      ],
    },
  },
  {
    id: 'mansion',
    label: '咒怨 · 佐伯凶宅',
    data: {
      title: '《咒怨 · 死寂之宅》',
      worldType: '灵异规则 / 怨念生存',
      difficulty: 'B 级',
      timeLimit: '7 天',
      location: '东京练马区 · 佐伯宅玄关',
      background:
        '怀着强烈怨恨而死的人，其怨念会在生前居住的场所化为诅咒。凡是踏入这座二层日式木屋的人，都会被伽椰子与俊雄的怨念标记。\n\n热武器与常规物理攻击对灵体几乎无效。轮回小队需依托灵类道具、精神力探测或探索隐藏生路熬过七日死劫。',
      missions: [
        {
          id: 'm-surv-1',
          type: 'survival',
          title: '在诅咒标记下存活七日',
          description: '无论身处凶宅内外，存活满 168 小时即可完成基础回归条件。',
          reward: '2000 奖励点数',
          penalty: '抹杀',
          status: 'active',
        },
        {
          id: 'm-hidden-1',
          type: 'hidden',
          title: '净化怨念源头',
          description: '找到伽椰子生前遗留的日记并摧毁其核心怨念锚点。',
          reward: '3500 奖励点数 + C级支线剧情×1',
          penalty: '怨念强度翻倍',
          status: 'active',
        },
      ],
    },
  },
  {
    id: 'blank',
    label: '空白剧本（自定义）',
    data: {
      title: '',
      worldType: '',
      difficulty: '',
      timeLimit: '',
      location: '',
      background: '',
      missions: [],
    },
  },
];
