/** 用户信息 */
export interface UserResource {
  user_id: number;
  is_admin: boolean;
  user_name: string;
}

export const ScanLayoutEnum = {
  Tree: 1,
  Flat: 2,
} as const;

export type ScanLayoutEnum =
  (typeof ScanLayoutEnum)[keyof typeof ScanLayoutEnum];
