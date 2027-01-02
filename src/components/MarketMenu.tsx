import { useState } from 'react';
import type { MarketItemId, PaymentMethod } from '../game/types';

interface MarketMenuProps {
  money: number;
  bankMoney: number;
  onBuyItem: (item: MarketItemId, payment: PaymentMethod) => void;
  onClose: () => void;
  restaurant?: boolean;
}

const sections = [
  {
    title: 'Comida y bebidas',
    items: [
      { id: 'sandwich', name: 'Sánguche de pollo', detail: 'Comer: +30 saciedad, salud y energía', price: 18, icon: '🥪' },
      { id: 'water', name: 'Agua embotellada', detail: 'Beber: +8 saciedad y energía', price: 5, icon: '💧' },
      { id: 'menu', name: 'Menú del día', detail: 'Comer: +55 saciedad, salud y energía', price: 16, icon: '🍛' },
    ] as const,
  },
  {
    title: 'Ropa y accesorios',
    items: [
      { id: 'shirt', name: 'Polo clásico', detail: 'Color nuevo para tu ropa', price: 55, icon: '👕' },
      { id: 'hoodie', name: 'Polera urbana', detail: 'Estilo urbano · se equipa al comprar', price: 95, icon: '🧥' },
      { id: 'jacket', name: 'Casaca deportiva', detail: 'Estilo deportivo · se equipa al comprar', price: 140, icon: '🥼' },
    ] as const,
  },
];

export function MarketMenu({ money, bankMoney, onBuyItem, onClose, restaurant = false }: MarketMenuProps) {
  const [payment, setPayment] = useState<PaymentMethod>('auto');
  const available = payment === 'cash' ? money : payment === 'bank' ? bankMoney : money + bankMoney;
  const restaurantSections = [{
    title: 'Cevichería · platos y bebidas',
    items: [
      { id: 'ceviche', name: 'Ceviche clásico', detail: 'Plato marino · +52 saciedad, salud y energía', price: 28, icon: '🐟' },
      { id: 'chicharron_pescado', name: 'Chicharrón de pescado', detail: 'Plato caliente · +48 saciedad, salud y energía', price: 32, icon: '🍤' },
      { id: 'leche_tigre', name: 'Leche de tigre', detail: 'Bebida marina · +18 saciedad y energía', price: 12, icon: '🥤' },
    ] as const,
  }];
  return (
    <div className="pointer-events-auto absolute inset-0 z-[90] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="market-title"
        className="max-h-[92dvh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-amber-300/25 bg-[#101722] text-white shadow-2xl"
      >
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-white/10 bg-[#101722]/95 px-5 py-4 backdrop-blur">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-amber-300">{restaurant ? 'Isla Costa Verde · Lima' : 'San Martín de Porres · Lima'}</p>
            <h2 id="market-title" className="mt-1 text-2xl font-black uppercase tracking-tight">{restaurant ? 'Cevichería El Muelle' : 'Mercado Don Lucho'}</h2>
            <p className="mt-1 text-xs text-white/55">{restaurant ? 'Pide un plato y disfrútalo en una mesa' : 'Comida, bebidas y ropa · Compra y consume al instante'}</p>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase tracking-widest text-white/45">Fondos disponibles</p>
            <p className="text-lg font-bold text-emerald-300">S/ {available.toLocaleString('es-PE')}</p>
            <div className="mt-2 flex gap-1">
              <button type="button" onClick={() => setPayment('cash')} aria-pressed={payment === 'cash'} className={payment === 'cash' ? 'rounded-md bg-emerald-300 px-2 py-1 text-[10px] font-bold text-slate-950' : 'rounded-md border border-white/15 px-2 py-1 text-[10px] text-white/65'}>Efectivo · S/ {money}</button>
              <button type="button" onClick={() => setPayment('bank')} aria-pressed={payment === 'bank'} className={payment === 'bank' ? 'rounded-md bg-emerald-300 px-2 py-1 text-[10px] font-bold text-slate-950' : 'rounded-md border border-white/15 px-2 py-1 text-[10px] text-white/65'}>Banco · S/ {bankMoney}</button>
              <button type="button" onClick={() => setPayment('auto')} aria-pressed={payment === 'auto'} className={payment === 'auto' ? 'rounded-md bg-emerald-300 px-2 py-1 text-[10px] font-bold text-slate-950' : 'rounded-md border border-white/15 px-2 py-1 text-[10px] text-white/65'}>Combinar fondos</button>
            </div>
            <button type="button" onClick={onClose} className="mt-2 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-white/75 hover:bg-white/10">Cerrar · Esc</button>
          </div>
        </header>
        <div className="grid gap-5 p-5 md:grid-cols-2">
          {(restaurant ? restaurantSections : sections).map((section) => (
            <div key={section.title}>
              <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-amber-200">{section.title}</h3>
              <div className="space-y-2">
                {section.items.map((item) => (
                  <article key={item.id} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.035] p-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-white/10 text-2xl">{item.icon}</div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold">{item.name}</p>
                      <p className="mt-0.5 text-[11px] leading-4 text-white/55">{item.detail}</p>
                      <p className="mt-1 text-xs font-bold text-emerald-300">S/ {item.price}</p>
                    </div>
                    <button
                      type="button"
                      disabled={available < item.price}
                      onClick={() => onBuyItem(item.id, payment)}
                      className="shrink-0 rounded-lg bg-amber-300 px-3 py-2 text-[10px] font-black uppercase tracking-wider text-slate-950 transition hover:bg-amber-200 disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      Comprar
                    </button>
                  </article>
                ))}
              </div>
            </div>
          ))}
        </div>
        <footer className="border-t border-white/10 px-5 py-3 text-[10px] leading-5 text-white/40">
          {restaurant ? 'Acércate al mostrador y pulsa E para ver la carta. Compra un plato y luego podrás sentarte en una de las mesas.' : 'Acércate al mostrador y pulsa E. Elige si pagarás con efectivo o desde el banco; las prendas compradas se equipan automáticamente.'}
        </footer>
      </section>
    </div>
  );
}
