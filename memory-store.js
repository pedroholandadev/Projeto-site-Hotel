const categories = [
  {
    id: "casal-standard",
    name: "Casal Standard",
    capacity: 2,
    inventory: 8,
    dailyRate: 280,
    description: "Quarto confortavel para duas pessoas, com cama de casal e cafe da manha."
  },
  {
    id: "casal-varanda",
    name: "Casal com Varanda",
    capacity: 2,
    inventory: 4,
    dailyRate: 360,
    description: "Categoria casal com varanda privativa, vista aberta e enxoval premium."
  },
  {
    id: "triplo",
    name: "Triplo",
    capacity: 3,
    inventory: 5,
    dailyRate: 430,
    description: "Ideal para familias pequenas ou grupos de tres hospedes."
  },
  {
    id: "familia",
    name: "Familia",
    capacity: 5,
    inventory: 3,
    dailyRate: 620,
    description: "Ambiente amplo para familias, com uma cama de casal e camas auxiliares."
  }
];

const reservations = [
  {
    id: "R-1001",
    categoryId: "casal-standard",
    checkin: "2026-06-10",
    checkout: "2026-06-14",
    status: "confirmed"
  },
  {
    id: "R-1002",
    categoryId: "casal-standard",
    checkin: "2026-06-12",
    checkout: "2026-06-16",
    status: "pending_payment"
  },
  {
    id: "R-1003",
    categoryId: "triplo",
    checkin: "2026-06-15",
    checkout: "2026-06-18",
    status: "confirmed"
  }
];

const guests = [];
const payments = [];

module.exports = {
  categories,
  reservations,
  guests,
  payments
};
