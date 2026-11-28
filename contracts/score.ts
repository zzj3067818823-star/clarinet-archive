export const OPTIONS = {
  instrumentation: ["单簧管与钢琴", "单簧管与管弦乐队", "无伴奏独奏", "室内乐", "练习曲与教程", "乐队分谱", "其他编制"],
  period: ["巴洛克", "古典", "浪漫", "20 世纪", "当代", "传统音乐", "未分期"],
  genre: ["协奏曲", "奏鸣曲", "练习曲", "幻想曲", "变奏曲", "二重奏", "三重奏", "五重奏", "小品", "其他"],
  relation: ["原作", "改编", "钢琴缩编", "节选", "教学材料"],
  clarinetType: ["未特别注明", "降 B 调单簧管", "A 调单簧管", "降 B 调／A 调单簧管", "降 E 调单簧管", "低音单簧管", "巴塞特单簧管"],
  difficulty: ["未评定", "入门", "初级", "中级", "中高级", "高级", "专业级"],
  fileRole: ["完整乐谱", "总谱", "分谱", "钢琴缩编", "教程", "来源目录"],
} as const;

export type ScoreView = {
  id: number;
  title: string;
  originalTitle: string | null;
  composer: string;
  catalogue: string | null;
  period: string;
  genre: string;
  instrumentation: string;
  clarinetType: string;
  relation: string;
  difficulty: string;
  fileRole: string;
  sourceName: string;
  sourceUrl: string | null;
  license: string;
  notes: string | null;
  fileKey: string | null;
  fileName: string | null;
  fileSize: number | null;
  mimeType: string | null;
  createdAt: Date;
};
