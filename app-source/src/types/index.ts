export type AccountType = 'cash' | 'bank' | 'ewallet' | 'savings'
export type TransactionType = 'income' | 'expense' | 'transfer'

export interface Account { id: string; name: string; type: AccountType; balance: number }

export interface Transaction {
  id: string
  date: string // ISO yyyy-mm-dd
  title: string
  category: string
  amount: number // luôn dương; chiều thu/chi xác định bởi `type`
  type: TransactionType
  accountId: string
}

export interface Shift {
  id: string
  date: string // ISO yyyy-mm-dd
  start: string // HH:mm
  end: string // HH:mm
  place: string
  hourlyRate: number
}

export interface MonthlyFlow { label: string; income: number; expense: number }
