export const starterProducts = [
  { id: 'p1', sku: 'FD-001', name: 'Rice (50kg bag)', category: 'Grains', unit: 'bag', cost: 68000, price: 76000, stock: 8, reorder: 12, expiry: '2027-06-30', sold30: 18 },
  { id: 'p2', sku: 'FD-002', name: 'Vegetable oil (5L)', category: 'Groceries', unit: 'bottle', cost: 8500, price: 10200, stock: 26, reorder: 15, expiry: '2027-03-15', sold30: 22 },
  { id: 'p3', sku: 'FD-003', name: 'Tomato paste (carton)', category: 'Groceries', unit: 'carton', cost: 14500, price: 17500, stock: 5, reorder: 8, expiry: '2026-12-20', sold30: 14 },
  { id: 'p4', sku: 'RT-001', name: 'Laundry detergent', category: 'Household', unit: 'pack', cost: 2200, price: 2900, stock: 42, reorder: 20, expiry: '', sold30: 8 },
  { id: 'p5', sku: 'AG-001', name: 'Organic fertiliser', category: 'Agriculture', unit: 'bag', cost: 12500, price: 16000, stock: 4, reorder: 6, expiry: '2027-09-01', sold30: 3 },
  { id: 'p6', sku: 'FD-004', name: 'Fresh yoghurt (1L)', category: 'Dairy', unit: 'bottle', cost: 1800, price: 2400, stock: 9, reorder: 10, expiry: '2026-12-05', sold30: 16 }
]

export const starterSales = [
  { id: 's1', product_id: 'p1', product_name: 'Rice (50kg bag)', quantity: 4, unit_price: 76000, unit_cost: 68000, total: 304000, created_at: daysAgo(1) },
  { id: 's2', product_id: 'p2', product_name: 'Vegetable oil (5L)', quantity: 6, unit_price: 10200, unit_cost: 8500, total: 61200, created_at: daysAgo(2) },
  { id: 's3', product_id: 'p3', product_name: 'Tomato paste (carton)', quantity: 3, unit_price: 17500, unit_cost: 14500, total: 52500, created_at: daysAgo(3) },
  { id: 's4', product_id: 'p6', product_name: 'Fresh yoghurt (1L)', quantity: 5, unit_price: 2400, unit_cost: 1800, total: 12000, created_at: daysAgo(4) },
  { id: 's5', product_id: 'p1', product_name: 'Rice (50kg bag)', quantity: 2, unit_price: 76000, unit_cost: 68000, total: 152000, created_at: daysAgo(7) }
]
export const starterPurchases = [
  { id: 'b1', product_id: 'p1', product_name: 'Rice (50kg bag)', quantity: 10, unit_cost: 68000, total: 680000, supplier: 'Northern Grains Ltd', created_at: daysAgo(12) },
  { id: 'b2', product_id: 'p6', product_name: 'Fresh yoghurt (1L)', quantity: 20, unit_cost: 1800, total: 36000, supplier: 'Fresh Dairy Co.', created_at: daysAgo(9) }
]
export const starterExpenses = [
  { id: 'e1', category: 'Transport', description: 'Delivery and logistics', amount: 18000, created_at: daysAgo(2) },
  { id: 'e2', category: 'Electricity', description: 'Shop power', amount: 12000, created_at: daysAgo(6) },
  { id: 'e3', category: 'Packaging', description: 'Shopping bags and packs', amount: 6500, created_at: daysAgo(10) }
]
function daysAgo(n) { const d = new Date(); d.setDate(d.getDate()-n); return d.toISOString() }
