import React from "react";
import { Provider, useDispatch, useSelector } from "react-redux";
import { configureStore, createSlice } from "@reduxjs/toolkit";
import  "./App.css"

/*
  Single-file React + Redux vending machine demo.
  - Uses Redux Toolkit slices for state
  - Tailwind classes for styling (assumes Tailwind is configured)
  - Exports default component which includes Provider + store

  Usage: drop this file into a create-react-app / Vite React project
  (make sure Tailwind is set up if you want the styles). Then import
  and render <VendingMachineApp /> in your app.
*/

// --- Data ---
const INITIAL_PRODUCTS = [
  { id: "cola", name: "Cola", price: 125, qty: 5, img: "🥤" },
  { id: "chips", name: "Chips", price: 100, qty: 4, img: "🍟" },
  { id: "choc", name: "Chocolate", price: 150, qty: 3, img: "🍫" },
  { id: "water", name: "Water", price: 75, qty: 6, img: "💧" },
];

const COIN_DENOMS = [100, 50, 25, 10, 5, 1]; // cents
const COIN_LABEL = (c) => (c >= 100 ? `${c / 100}$` : `${c}¢`);

// --- Redux slices ---
const vendingSlice = createSlice({
  name: "vending",
  initialState: {
    products: INITIAL_PRODUCTS,
    credit: 0, // in cents
    message: "Welcome! Insert coins or select a product.",
    dispensed: null, // last dispensed product
    change: [], // array of coin values returned just now
    machineCash: { 100: 5, 50: 10, 25: 20, 10: 50, 5: 50, 1: 100 },
    // Machine internal coin storage used to give change
  },
  reducers: {
    insertCoin(state, action) {
      const coin = action.payload; // coin in cents
      state.credit += coin;
      // machine accepts the coin into its cash reserve
      state.machineCash[coin] = (state.machineCash[coin] || 0) + 1;
      state.message = `Inserted ${COIN_LABEL(coin)}.`;
    },
    selectProduct(state, action) {
      const id = action.payload;
      const product = state.products.find((p) => p.id === id);
      if (!product) {
        state.message = "Product not found.";
        return;
      }
      if (product.qty <= 0) {
        state.message = `${product.name} is sold out.`;
        return;
      }
      if (state.credit < product.price) {
        const need = product.price - state.credit;
        state.message = `Insert ${need}¢ more to buy ${product.name}.`;
        return;
      }

      // vend: reduce qty, subtract price, compute change
      product.qty -= 1;
      state.credit -= product.price;
      state.dispensed = product;
      state.message = `Dispensed ${product.name}.`;

      // compute and dispense change if any
      const changeAmount = state.credit; // leftover credit becomes change
      state.change = computeChange(changeAmount, state.machineCash);
      // remove the coins used for change from machineCash
      for (const c of state.change) {
        state.machineCash[c] = (state.machineCash[c] || 0) - 1;
      }
      // clear credit after giving change
      state.credit = 0;
    },
    returnCoins(state) {
      // user presses return, try to return what they're holding
      if (state.credit === 0) {
        state.message = "No coins to return.";
        state.change = [];
        return;
      }
      state.change = computeChange(state.credit, state.machineCash);
      // subtract the returned coins from machine reserve
      for (const c of state.change) {
        state.machineCash[c] = (state.machineCash[c] || 0) - 1;
      }
      state.message = `Returned ${state.change.reduce((s, c) => s + c, 0)}¢.`;
      state.credit = 0;
    },
    restock(state, action) {
      const { id, qty } = action.payload; // admin action
      const product = state.products.find((p) => p.id === id);
      if (product) product.qty += qty;
      state.message = `Restocked ${id} by ${qty}.`;
    },
    setMessage(state, action) {
      state.message = action.payload;
    },
    emptyChange(state) {
      state.change = [];
    },
    resetMachine(state) {
      state.products = INITIAL_PRODUCTS.map((p) => ({ ...p }));
      state.credit = 0;
      state.message = "Machine reset.";
      state.dispensed = null;
      state.change = [];
      state.machineCash = { 100: 5, 50: 10, 25: 20, 10: 50, 5: 50, 1: 100 };
    },
  },
});

const { actions, reducer } = vendingSlice;

// --- Helper: greedy change algorithm with available coins ---
function computeChange(amount, machineCash) {
  // amount in cents
  if (amount <= 0) return [];
  let remaining = amount;
  const change = [];
  // try greedy but respecting machineCash counts
  for (const denom of COIN_DENOMS) {
    let need = Math.floor(remaining / denom);
    let available = machineCash[denom] || 0;
    const take = Math.min(need, available);
    for (let i = 0; i < take; i++) change.push(denom);
    remaining -= take * denom;
  }

  if (remaining === 0) return change;

  // if exact change couldn't be made due to lack of coins, attempt backtracking
  // Simple backtracking recursive search with pruning to find combination that sums to amount
  const denoms = COIN_DENOMS;
  const avail = denoms.map((d) => machineCash[d] || 0);

  const solution = [];
  function backtrack(idx, rem) {
    if (rem === 0) return true;
    if (rem < 0 || idx >= denoms.length) return false;
    const d = denoms[idx];
    const maxTake = Math.min(Math.floor(rem / d), avail[idx]);
    for (let t = maxTake; t >= 0; t--) {
      // choose t coins of denom d
      for (let k = 0; k < t; k++) solution.push(d);
      if (backtrack(idx + 1, rem - t * d)) return true;
      for (let k = 0; k < t; k++) solution.pop();
    }
    return false;
  }

  if (backtrack(0, amount)) return solution;
  // fallback: give nothing if cannot make change
  return [];
}

// --- store ---
const store = configureStore({ reducer: { vending: reducer } });

// --- UI components ---
function ProductCard({ p }) {
  const dispatch = useDispatch();
  const credit = useSelector((s) => s.vending.credit);

  return (
    <div className=" product-card border rounded-2xl p-3 flex flex-col items-center gap-2 shadow-sm bg-white">
      <div className="text-4xl">{p.img}</div>
      <div className="font-semibold">{p.name}</div>
      <div className="text-sm">Price: {p.price >= 100 ? `$${(p.price / 100).toFixed(2)}` : `${p.price}¢`}</div>
      <div className="text-xs text-slate-500">Qty: {p.qty}</div>
      <button
        onClick={() => dispatch(actions.selectProduct(p.id))}
        disabled={p.qty <= 0 || credit < p.price}
        className={`mt-2 w-full rounded-xl py-1 px-2 font-medium transition disabled:opacity-40 disabled:cursor-not-allowed border`}
      >
        Buy
      </button>
    </div>
  );
}

function CoinButton({ value }) {
  const dispatch = useDispatch();
  return (
    <button
      onClick={() => dispatch(actions.insertCoin(value))}
      className="px-3 py-1 rounded-full border hover:scale-105 transition"
    >
      {COIN_LABEL(value)}
    </button>
  );
}

export default function App() {
  return (
    <Provider store={store}>
      <VendingMachineUI />
    </Provider>
  );
}

function VendingMachineUI() {
  const vending = useSelector((s) => s.vending);
  const dispatch = useDispatch();

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 to-slate-50 p-6 flex items-center justify-center">
      <div className="w-full max-w-4xl bg-gradient-to-b from-white to-slate-50 p-6 rounded-3xl shadow-2xl">
        <header className="flex items-center justify-between mb-6">
          <h1 className="text-2xl font-bold">Vending Machine</h1>
          
        </header>

        <main className="container grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* left: product grid */}
          <div className="md:col-span-2">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {vending.products.map((p) => (
                <ProductCard key={p.id} p={p} />
              ))}
            </div>
          </div>

          {/* right: machine panel */}
          
          <aside className="credit bg-slate-50 p-4 rounded-2xl border flex flex-col gap-4">
            <div className="p-3 rounded-xl bg-white border flex flex-col items-center">
              <div className="p-3 rounded-xl bg-white border">
              {/* <div className="text-sm text-slate-500">Machine Message</div> */}
              <div className="mt-2 text-sm" >{vending.message}</div>
            </div>
              <div className="text-sm text-slate-500">Credit</div>
              <div className="text-2xl font-semibold">{formatMoney(vending.credit)}</div>
              <div className="mt-2 flex gap-2 flex-wrap justify-center">
                {COIN_DENOMS.map((c) => (
                  <CoinButton key={c} value={c} />
                ))}
              </div>
            </div>

            

            <div className="p-3 rounded-xl bg-white border flex flex-col gap-2">
              <div className="flex justify-between items-center text-sm text-slate-500">
                <div>Last Dispensed</div>
                
              </div>
              <div className="text-lg font-medium">{vending.dispensed ? vending.dispensed.name : "—"}</div>
              <div className="text-sm text-slate-600">{vending.dispensed ? `Enjoy your ${vending.dispensed.name}!` : "No item"}</div>
              <div className="mt-2 flex gap-2">
                <button
                  onClick={() => dispatch(actions.emptyChange())}
                  className="px-3 py-1 rounded-md border"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-white border">
              <div className="flex justify-between items-center">
                <div>
                  
                  <div className="mt-1 font-semibold">{vending.change.length ? vending.change.map((c, i) => <span key={i} className="mr-1">{COIN_LABEL(c)}</span>) : "—"}</div>
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    onClick={() => dispatch(actions.returnCoins())}
                    className="px-3 py-1 rounded-md border"
                  >
                    Return
                  </button>
                  <button
                    onClick={() => dispatch(actions.resetMachine())}
                    className="px-3 py-1 rounded-md border text-xs"
                    title="Developer: reset state"
                  >
                    Reset
                  </button>
                </div>
              </div>
            </div>

            <div className="Adminside p-3 rounded-xl bg-white border text-xs text-slate-600">
              <div className="font-medium">Admin: Machine cash</div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {Object.entries(vending.machineCash).map(([k, v]) => (
                  <div key={k} className="text-xs">
                    {COIN_LABEL(Number(k))}: {v}
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </main>

        <footer className="mt-6 flex justify-between items-center text-sm text-slate-500">
          
        </footer>
      </div>
    </div>
  );
}

function formatMoney(cents) {
  if (cents >= 100) return `$${(cents / 100).toFixed(2)}`;
  return `${cents}¢`;
}
