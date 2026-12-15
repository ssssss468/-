import { z } from 'zod';

export const budgetItem = z.object({
  key: z.string(),
  row: z.number().int().positive(),
  name: z.string(),
  quantity: z.number().positive(),
  photo: z.string(),
});
export type BudgetItem = z.infer<typeof budgetItem>;
export interface BudgetChecklistResult {
  items: BudgetItem[];
  error?: string;
}
