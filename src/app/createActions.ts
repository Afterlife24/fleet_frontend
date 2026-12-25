import { CalendarPlus, FilePlus2, FileSignature, Forklift, Truck, Undo2, UserPlus, type LucideIcon } from 'lucide-react';

/**
 * Every "create" the app offers from anywhere (the top bar's "+ New" and the command palette). Each opens the screen
 * with `?new=1`, and the screen opens its form (useOpenOnParam). Only shown when the app is active and the role may use it.
 */
export interface CreateAction {
  label: string;
  hint: string;
  to: string;
  appId: string;
  icon: LucideIcon;
  /** Words the command palette also matches. */
  keywords: string;
}

export const CREATE_ACTIONS: CreateAction[] = [
  { label: 'New quotation', hint: 'Price a hire for a customer', to: '/crm?new=1', appId: 'crm', icon: FilePlus2, keywords: 'quote crm sell' },
  { label: 'New customer', hint: 'Add a company you hire to', to: '/customer-ani?new=1', appId: 'customer_ani', icon: UserPlus, keywords: 'client company' },
  { label: 'New LPO', hint: "Record the customer's purchase order", to: '/docs/lpo?new=1', appId: 'lpo', icon: FileSignature, keywords: 'purchase order' },
  { label: 'New booking', hint: 'Plan a machine for dates', to: '/planner?new=1', appId: 'planner', icon: CalendarPlus, keywords: 'planner reserve' },
  { label: 'New delivery note', hint: 'Send a machine to site', to: '/docs/delivery-note?new=1', appId: 'delivery_note', icon: Truck, keywords: 'dn deliver dispatch' },
  { label: 'Start a collection', hint: 'Bring a machine back off hire', to: '/docs/collection-note?new=1', appId: 'collection_note', icon: Undo2, keywords: 'off hire return cn' },
  { label: 'Add machine', hint: 'Register a machine in the fleet', to: '/fleet?new=1', appId: 'fleet', icon: Forklift, keywords: 'fleet asset equipment' },
];
