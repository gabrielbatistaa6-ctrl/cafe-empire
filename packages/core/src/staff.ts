import { cents, type Cents } from './money'

export type StaffRole = 'barista' | 'atendente'

export interface Offer {
  id: string
  title: string
  role: StaffRole
  /** Multiplicador da velocidade de preparo. */
  speed: number
  /** Salário pago a cada dia do jogo. */
  wage: Cents
  /** Taxa única de contratação. */
  fee: Cents
  description: string
}

export const OFFERS: readonly Offer[] = [
  { id: 'barista-1', title: 'Barista aprendiz', role: 'barista', speed: 1, wage: cents(9000), fee: cents(5000), description: 'Prepara cafés em ritmo normal.' },
  { id: 'barista-2', title: 'Barista veterano', role: 'barista', speed: 1.6, wage: cents(20000), fee: cents(12000), description: 'Prepara 60% mais rápido.' },
  { id: 'atendente-1', title: 'Atendente', role: 'atendente', speed: 1, wage: cents(6000), fee: cents(3000), description: 'Serve bolos, deixando os baristas nas bebidas.' },
]

export const MAX_STAFF = 6
export const NAMES = ['Bia', 'Caio', 'Dani', 'Edu', 'Fabi', 'Gui', 'Helô', 'Igor', 'Joana', 'Léo', 'Mari', 'Nando']

export const findOffer = (id: string) => OFFERS.find((o) => o.id === id)
