const fallbackCategories = [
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

const fallbackReservations = [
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

const searchForm = document.querySelector("#search-form");
const guestForm = document.querySelector("#guest-form");
const roomList = document.querySelector("#room-list");
const searchMessage = document.querySelector("#search-message");
const emptySummary = document.querySelector("#empty-summary");
const bookingSummary = document.querySelector("#booking-summary");
const confirmation = document.querySelector("#confirmation");
const confirmationText = document.querySelector("#confirmation-text");
const photoModal = document.querySelector("#photo-modal");
const closePhotoModal = document.querySelector("#close-photo-modal");
const datePicker = document.querySelector("#date-picker");
const calendarTitle = document.querySelector("#calendar-title");
const dateGrid = document.querySelector("#date-grid");
const prevMonth = document.querySelector("#prev-month");
const nextMonth = document.querySelector("#next-month");

const fields = {
  checkin: document.querySelector("#checkin"),
  checkout: document.querySelector("#checkout"),
  guests: document.querySelector("#guests"),
  category: document.querySelector("#summary-category"),
  dates: document.querySelector("#summary-dates"),
  summaryGuests: document.querySelector("#summary-guests"),
  nights: document.querySelector("#summary-nights"),
  total: document.querySelector("#summary-total"),
  guestName: document.querySelector("#guest-name"),
  guestPhone: document.querySelector("#guest-phone"),
  guestDocument: document.querySelector("#guest-document"),
  guestNotes: document.querySelector("#guest-notes")
};

let currentSearch = null;
let selectedCategory = null;
let availableCategories = [];
let apiOnline = true;
let activeDateField = null;
let visibleCalendarDate = new Date();

function initDates() {
  const today = new Date();
  const tomorrow = addDays(today, 1);
  const afterTomorrow = addDays(today, 2);

  fields.checkin.dataset.min = toDateInput(today);
  fields.checkout.dataset.min = toDateInput(tomorrow);
  setDateFieldValue(fields.checkin, toDateInput(tomorrow));
  setDateFieldValue(fields.checkout, toDateInput(afterTomorrow));
}

function addDays(date, amount) {
  const nextDate = new Date(date);
  nextDate.setDate(nextDate.getDate() + amount);
  return nextDate;
}

function toDateInput(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function parseDate(value) {
  return new Date(`${value}T12:00:00`);
}

function formatDate(value) {
  return parseDate(value).toLocaleDateString("pt-BR");
}

function getDateFieldValue(field) {
  return field.dataset.value || "";
}

function setDateFieldValue(field, value) {
  field.dataset.value = value;
  field.value = formatDate(value);
}

function formatCurrency(value) {
  return Number(value).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });
}

function getNights(checkin, checkout) {
  const millisecondsPerDay = 1000 * 60 * 60 * 24;
  return Math.round((parseDate(checkout) - parseDate(checkin)) / millisecondsPerDay);
}

function datesOverlap(aStart, aEnd, bStart, bEnd) {
  return parseDate(aStart) < parseDate(bEnd) && parseDate(aEnd) > parseDate(bStart);
}

function validateSearch(checkin, checkout, guests) {
  const nights = getNights(checkin, checkout);

  if (!checkin || !checkout) {
    return "Informe as datas de check-in e check-out.";
  }

  if (nights <= 0) {
    return "O check-out precisa ser depois do check-in.";
  }

  if (guests < 1) {
    return "Informe pelo menos 1 hospede.";
  }

  return "";
}

async function fetchAvailability(search) {
  const params = new URLSearchParams({
    checkin: search.checkin,
    checkout: search.checkout,
    guests: String(search.guests)
  });
  const response = await fetch(`/api/availability?${params}`);

  if (!response.ok) {
    throw new Error("Nao foi possivel consultar a API.");
  }

  return response.json();
}

function getFallbackAvailability(search) {
  return fallbackCategories.map((category) => {
    const booked = fallbackReservations.filter(
      (reservation) =>
        reservation.categoryId === category.id &&
        ["pending_payment", "confirmed"].includes(reservation.status) &&
        datesOverlap(search.checkin, search.checkout, reservation.checkin, reservation.checkout)
    ).length;
    const available = category.inventory - booked;

    return {
      ...category,
      available,
      total: category.dailyRate * search.nights,
      canBook: available > 0 && search.guests <= category.capacity
    };
  });
}

async function createReservation() {
  const payload = {
    categoryId: selectedCategory.id,
    checkin: currentSearch.checkin,
    checkout: currentSearch.checkout,
    guests: currentSearch.guests,
    notes: fields.guestNotes.value.trim(),
    guest: {
      name: fields.guestName.value.trim(),
      phone: fields.guestPhone.value.trim(),
      document: fields.guestDocument.value.trim()
    }
  };

  if (!apiOnline) {
    const reservation = {
      id: `R-${Date.now().toString().slice(-6)}`,
      categoryId: selectedCategory.id,
      checkin: currentSearch.checkin,
      checkout: currentSearch.checkout,
      status: "pending_payment"
    };

    fallbackReservations.push(reservation);
    return {
      reservation: {
        ...reservation,
        total: selectedCategory.total
      },
      category: selectedCategory,
      payment: {
        provider: "mock",
        pixQrCode: `PIX-SIMULADO-${reservation.id}`,
        paymentUrl: window.location.href,
        status: "pending"
      }
    };
  }

  const response = await fetch("/api/reservations", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Nao foi possivel criar a reserva.");
  }

  return data;
}

function renderRooms() {
  if (!currentSearch) {
    roomList.innerHTML = "";
    return;
  }

  const cards = availableCategories.map((category) => {
    const unavailableReason =
      currentSearch.guests > category.capacity
        ? `Capacidade maxima: ${category.capacity} hospede(s)`
        : "Sem unidades livres para o periodo";

    return `
      <article class="room-card ${category.canBook ? "" : "unavailable"}">
        <div>
          <div class="room-title">
            <h3>${category.name}</h3>
            <span class="badge">${category.available} unidade(s) livre(s)</span>
          </div>
          <p>${category.description}</p>
          <div class="room-meta">
            <span>Ate ${category.capacity} hospede(s)</span>
            <span>${formatCurrency(category.dailyRate)} por diaria</span>
            <span>${category.canBook ? "Disponivel agora" : unavailableReason}</span>
          </div>
        </div>
        <div class="price-box">
          <span class="price">${formatCurrency(category.total)}</span>
          <div class="room-actions">
            ${
              category.id === "casal-standard"
                ? '<button class="secondary-button" type="button" data-open-photos="casal-standard">Ver fotos</button>'
                : ""
            }
            <button type="button" data-category-id="${category.id}" ${category.canBook ? "" : "disabled"}>
              Selecionar
            </button>
          </div>
        </div>
      </article>
    `;
  });

  roomList.innerHTML = cards.join("");
}

function updateSearchMessage() {
  const availableCount = availableCategories.filter((category) => category.canBook).length;
  const apiHint = apiOnline ? "" : " Usando dados locais porque a API nao respondeu.";

  searchMessage.classList.toggle("warning", availableCount === 0 || !apiOnline);
  searchMessage.textContent =
    availableCount > 0
      ? `${availableCount} categoria(s) disponivel(is) para ${currentSearch.nights} diaria(s).${apiHint}`
      : `Nenhuma categoria disponivel para esses criterios.${apiHint}`;
}

function clearSummary() {
  selectedCategory = null;
  emptySummary.classList.remove("hidden");
  bookingSummary.classList.add("hidden");
}

function updateSummary(category) {
  selectedCategory = category;

  fields.category.textContent = category.name;
  fields.dates.textContent = `${formatDate(currentSearch.checkin)} a ${formatDate(currentSearch.checkout)}`;
  fields.summaryGuests.textContent = `${currentSearch.guests} hospede(s)`;
  fields.nights.textContent = `${currentSearch.nights} diaria(s)`;
  fields.total.textContent = formatCurrency(category.total);

  emptySummary.classList.add("hidden");
  bookingSummary.classList.remove("hidden");
  confirmation.classList.add("hidden");
}

function showReservationCreated(data) {
  const paymentDetails = [
    data.payment?.pixQrCode ? `Pix: ${data.payment.pixQrCode}` : "",
    data.payment?.paymentUrl ? `Link de pagamento: ${data.payment.paymentUrl}` : ""
  ]
    .filter(Boolean)
    .join(" | ");

  confirmationText.textContent = `Reserva ${data.reservation.id} criada como pendente de pagamento. Assim que o webhook do pagamento aprovar, o sistema altera o status para confirmada e dispara WhatsApp/e-mail. ${paymentDetails}`;
  confirmation.classList.remove("hidden");
  confirmation.focus();
}

searchForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const checkin = getDateFieldValue(fields.checkin);
  const checkout = getDateFieldValue(fields.checkout);
  const guests = Number(fields.guests.value);
  const error = validateSearch(checkin, checkout, guests);

  if (error) {
    searchMessage.textContent = error;
    searchMessage.classList.add("warning");
    roomList.innerHTML = "";
    clearSummary();
    return;
  }

  currentSearch = {
    checkin,
    checkout,
    guests,
    nights: getNights(checkin, checkout)
  };

  fields.checkout.dataset.min = toDateInput(addDays(parseDate(checkin), 1));
  clearSummary();
  confirmation.classList.add("hidden");
  searchMessage.textContent = "Consultando disponibilidade...";

  try {
    availableCategories = await fetchAvailability(currentSearch);
    apiOnline = true;
  } catch (error) {
    availableCategories = getFallbackAvailability(currentSearch);
    apiOnline = false;
  }

  renderRooms();
  updateSearchMessage();
});

roomList.addEventListener("click", (event) => {
  const photoButton = event.target.closest("button[data-open-photos]");
  if (photoButton) {
    photoModal.classList.remove("hidden");
    closePhotoModal.focus();
    return;
  }

  const button = event.target.closest("button[data-category-id]");
  if (!button || !currentSearch) {
    return;
  }

  const category = availableCategories.find((item) => item.id === button.dataset.categoryId);
  if (category) {
    updateSummary(category);
  }
});

closePhotoModal.addEventListener("click", () => {
  photoModal.classList.add("hidden");
});

photoModal.addEventListener("click", (event) => {
  if (event.target === photoModal) {
    photoModal.classList.add("hidden");
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    photoModal.classList.add("hidden");
    closeDatePicker();
  }
});

guestForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!selectedCategory || !currentSearch) {
    return;
  }

  try {
    const data = await createReservation();
    showReservationCreated(data);
    guestForm.reset();
    clearSummary();
    availableCategories = apiOnline
      ? await fetchAvailability(currentSearch)
      : getFallbackAvailability(currentSearch);
    renderRooms();
    updateSearchMessage();
  } catch (error) {
    searchMessage.textContent = error.message;
    searchMessage.classList.add("warning");
  }
});

fields.checkin.addEventListener("change", () => {
  const checkin = getDateFieldValue(fields.checkin);

  if (!checkin) {
    return;
  }

  const minCheckout = toDateInput(addDays(parseDate(checkin), 1));
  fields.checkout.dataset.min = minCheckout;

  if (!getDateFieldValue(fields.checkout) || parseDate(getDateFieldValue(fields.checkout)) <= parseDate(checkin)) {
    setDateFieldValue(fields.checkout, minCheckout);
  }
});

function openDatePicker(field) {
  activeDateField = field;
  visibleCalendarDate = parseDate(getDateFieldValue(field) || field.dataset.min || toDateInput(new Date()));
  renderCalendar();

  const rect = field.getBoundingClientRect();
  const pageLeft = rect.left + window.scrollX;
  const pageTop = rect.bottom + window.scrollY + 8;
  const maxLeft = window.scrollX + window.innerWidth - 312;

  datePicker.style.left = `${Math.min(pageLeft, maxLeft)}px`;
  datePicker.style.top = `${pageTop}px`;
  datePicker.classList.remove("hidden");
}

function closeDatePicker() {
  datePicker.classList.add("hidden");
  activeDateField = null;
}

function renderCalendar() {
  const year = visibleCalendarDate.getFullYear();
  const month = visibleCalendarDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const firstGridDate = addDays(firstDay, -firstDay.getDay());
  const selected = activeDateField ? getDateFieldValue(activeDateField) : "";
  const min = activeDateField?.dataset.min || "";

  calendarTitle.textContent = firstDay.toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric"
  });

  dateGrid.innerHTML = "";

  for (let index = 0; index < 42; index += 1) {
    const date = addDays(firstGridDate, index);
    const iso = toDateInput(date);
    const button = document.createElement("button");

    button.type = "button";
    button.className = "date-day";
    button.textContent = String(date.getDate());
    button.dataset.date = iso;

    if (date.getMonth() !== month) {
      button.classList.add("is-muted");
    }

    if (iso === selected) {
      button.classList.add("is-selected");
    }

    if (min && parseDate(iso) < parseDate(min)) {
      button.disabled = true;
    }

    dateGrid.appendChild(button);
  }
}

fields.checkin.addEventListener("click", () => openDatePicker(fields.checkin));
fields.checkout.addEventListener("click", () => openDatePicker(fields.checkout));

prevMonth.addEventListener("click", () => {
  visibleCalendarDate = new Date(
    visibleCalendarDate.getFullYear(),
    visibleCalendarDate.getMonth() - 1,
    1
  );
  renderCalendar();
});

nextMonth.addEventListener("click", () => {
  visibleCalendarDate = new Date(
    visibleCalendarDate.getFullYear(),
    visibleCalendarDate.getMonth() + 1,
    1
  );
  renderCalendar();
});

dateGrid.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-date]");

  if (!button || button.disabled || !activeDateField) {
    return;
  }

  setDateFieldValue(activeDateField, button.dataset.date);
  activeDateField.dispatchEvent(new Event("change"));
  closeDatePicker();
});

document.addEventListener("click", (event) => {
  if (
    datePicker.classList.contains("hidden") ||
    datePicker.contains(event.target) ||
    event.target === fields.checkin ||
    event.target === fields.checkout
  ) {
    return;
  }

  closeDatePicker();
});

initDates();
searchForm.requestSubmit();
