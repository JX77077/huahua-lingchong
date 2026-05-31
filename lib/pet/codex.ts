// 图鉴定义：每本花谱由若干植物组成，集齐触发里程碑动画。
export interface Codex {
  id: string;
  name: string;
  plants: string[];
}

export const CODEXES: Codex[] = [
  {
    id: "spring_flowers",
    name: "春日花谱",
    plants: ["月季", "君子兰", "茉莉", "栀子", "多肉"],
  },
];

/** 找出某植物属于哪本花谱。 */
export function codexesContaining(plant: string): Codex[] {
  return CODEXES.filter((c) => c.plants.includes(plant));
}
