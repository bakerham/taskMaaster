const taskForm = document.getElementById("task-form");
const titleInput = document.getElementById("task-title");
const ownerInput = document.getElementById("task-owner");
const statusInput = document.getElementById("task-status");
const dueDateInput = document.getElementById("task-due-date");

const pendingGroups = document.getElementById("pending-groups");
const groupByInput = document.getElementById("group-by");
const taskTemplate = document.getElementById("task-item-template");

const reminderForm = document.getElementById("reminder-form");
const reminderTimeInput = document.getElementById("reminder-time");
const reminderStatus = document.getElementById("reminder-status");
const notifyToggle = document.getElementById("notify-toggle");

const userForm = document.getElementById("user-form");
const userNameInput = document.getElementById("user-name");
const userRoleInput = document.getElementById("user-role");
const userEmailInput = document.getElementById("user-email");
const userNoteInput = document.getElementById("user-note");
const userSaveStatus = document.getElementById("user-save-status");
const userStats = document.getElementById("user-stats");

const scribeForm = document.getElementById("scribe-form");
const scribeNameInput = document.getElementById("scribe-name");
const scribeList = document.getElementById("scribe-list");

const pages = document.querySelectorAll(".page");
const navLinks = document.querySelectorAll(".nav-link");

let reminderTimerId;
let cachedScribes = [];
let cachedTasks = [];

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || `Request failed (${response.status})`);
  }

  return response.json();
}

function formatStatus(status) {
  return {
    todo: "To Do",
    "in-progress": "In Progress",
    blocked: "Blocked",
    done: "Done",
  }[status] || status;
}

function groupLabel(key, value) {
  if (key === "status") return formatStatus(value);
  if (key === "owner") return value || "Unassigned";
  return value;
}

function groupedTasks(tasks, key) {
  const map = new Map();
  tasks.forEach((task) => {
    const groupKey = task[key] || "Unassigned";
    if (!map.has(groupKey)) map.set(groupKey, []);
    map.get(groupKey).push(task);
  });
  return [...map.entries()].sort(([a], [b]) => String(a).localeCompare(String(b)));
}

function renderOwnerOptions(selectElement, selectedValue) {
  selectElement.innerHTML = "";
  cachedScribes.forEach((scribe) => {
    const option = document.createElement("option");
    option.value = scribe.name;
    option.textContent = scribe.name;
    if (scribe.name === selectedValue) option.selected = true;
    selectElement.appendChild(option);
  });
}

function renderTaskItems(listElement, tasks) {
  listElement.innerHTML = "";

  tasks.forEach((task) => {
    const clone = taskTemplate.content.cloneNode(true);
    const item = clone.querySelector(".task-item");
    const title = clone.querySelector("h3");
    const meta = clone.querySelector(".meta");
    const ownerField = clone.querySelector(".owner-input");
    const statusField = clone.querySelector(".status-select");
    const deleteBtn = clone.querySelector(".delete-btn");

    title.textContent = task.title;
    meta.textContent = `Due ${task.dueDate} • ${formatStatus(task.status)}`;
    renderOwnerOptions(ownerField, task.owner);
    statusField.value = task.status;

    ownerField.addEventListener("change", async (event) => {
      await api(`/api/tasks/${task.id}`, {
        method: "PUT",
        body: JSON.stringify({ owner: event.target.value }),
      });
      await loadAndRender();
    });

    statusField.addEventListener("change", async (event) => {
      await api(`/api/tasks/${task.id}`, {
        method: "PUT",
        body: JSON.stringify({ status: event.target.value }),
      });
      await loadAndRender();
    });

    deleteBtn.addEventListener("click", async () => {
      await api(`/api/tasks/${task.id}`, { method: "DELETE" });
      await loadAndRender();
    });

    listElement.appendChild(item);
  });
}

function renderPendingGroups() {
  pendingGroups.innerHTML = "";
  const pending = cachedTasks.filter((task) => task.status !== "done");

  if (!pending.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "No pending quests. The realm rests easy.";
    pendingGroups.appendChild(empty);
    return;
  }

  const groups = groupedTasks(pending, groupByInput.value);
  groups.forEach(([value, tasks]) => {
    const card = document.createElement("section");
    card.className = "group-card";

    const heading = document.createElement("h3");
    heading.textContent = `${groupLabel(groupByInput.value, value)} (${tasks.length})`;

    const list = document.createElement("ul");
    list.className = "task-list";
    renderTaskItems(list, tasks);

    card.append(heading, list);
    pendingGroups.appendChild(card);
  });
}

function renderUserStats() {
  const pending = cachedTasks.filter((task) => task.status !== "done").length;
  const done = cachedTasks.filter((task) => task.status === "done").length;

  userStats.innerHTML = "";
  [`Total quests: ${cachedTasks.length}`, `Pending quests: ${pending}`, `Completed quests: ${done}`].forEach(
    (text) => {
      const li = document.createElement("li");
      li.className = "task-item";
      li.textContent = text;
      userStats.appendChild(li);
    }
  );
}

function renderScribes() {
  scribeList.innerHTML = "";
  if (!cachedScribes.length) {
    const empty = document.createElement("li");
    empty.className = "muted";
    empty.textContent = "No scribes yet. Add one to assign owners.";
    scribeList.appendChild(empty);
    ownerInput.innerHTML = '<option value="">Add a scribe first</option>';
    return;
  }

  renderOwnerOptions(ownerInput, cachedScribes[0].name);

  cachedScribes.forEach((scribe) => {
    const li = document.createElement("li");
    li.className = "task-item scribe-row";
    li.textContent = scribe.name;

    const button = document.createElement("button");
    button.className = "danger";
    button.type = "button";
    button.textContent = "Remove";
    button.addEventListener("click", async () => {
      await api(`/api/scribes/${scribe.id}`, { method: "DELETE" });
      await loadAndRender();
    });

    li.appendChild(button);
    scribeList.appendChild(li);
  });
}

function reminderSummary(tasks) {
  const due = tasks.filter((task) => task.status !== "done");
  if (!due.length) return "All clear! No unfinished quests remain.";
  const titles = due.slice(0, 3).map((task) => task.title).join(", ");
  const overflow = due.length > 3 ? ` +${due.length - 3} more` : "";
  return `${due.length} quests need attention: ${titles}${overflow}`;
}

async function updateReminderText() {
  const reminder = await api("/api/reminder");
  if (!reminder.time) {
    reminderStatus.textContent = "No daily herald scheduled yet.";
    return;
  }
  reminderTimeInput.value = reminder.time;
  reminderStatus.textContent = `Daily herald set for ${reminder.time}.`;
}

async function loadUserProfile() {
  const user = await api("/api/user");
  userNameInput.value = user.name || "";
  userRoleInput.value = user.role || "";
  userEmailInput.value = user.email || "";
  userNoteInput.value = user.note || "";
  return user;
}

function scheduleReminderTimer() {
  clearTimeout(reminderTimerId);
  if (!reminderTimeInput.value) return;

  const now = new Date();
  const [hours, minutes] = reminderTimeInput.value.split(":").map(Number);
  const next = new Date(now);
  next.setHours(hours, minutes, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);

  reminderTimerId = setTimeout(async () => {
    await fireDailyReminder();
    scheduleReminderTimer();
  }, next.getTime() - now.getTime());
}

function maybeSendNotification(message) {
  if (!("Notification" in window)) return;
  if (Notification.permission === "granted") {
    new Notification("Task Master Daily Herald", { body: message });
  }
}

async function fireDailyReminder() {
  const user = await api("/api/user");
  const summary = `${user.note ? `${user.note}: ` : ""}${reminderSummary(cachedTasks)}`;
  reminderStatus.textContent = summary;
  maybeSendNotification(summary);
}

function setRoute(routeName) {
  const route = ["tasks", "add", "user"].includes(routeName) ? routeName : "tasks";
  pages.forEach((page) => page.classList.toggle("active", page.dataset.page === route));
  navLinks.forEach((link) => link.classList.toggle("active", link.dataset.route === route));
}

function routeFromHash() {
  return window.location.hash.replace("#", "") || "tasks";
}

async function loadAndRender() {
  [cachedScribes, cachedTasks] = await Promise.all([api("/api/scribes"), api("/api/tasks")]);
  renderScribes();
  renderPendingGroups();
  renderUserStats();
}

taskForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!ownerInput.value) return;

  await api("/api/tasks", {
    method: "POST",
    body: JSON.stringify({
      title: titleInput.value.trim(),
      owner: ownerInput.value,
      status: statusInput.value,
      dueDate: dueDateInput.value,
    }),
  });

  taskForm.reset();
  statusInput.value = "todo";
  dueDateInput.valueAsDate = new Date();
  await loadAndRender();
  window.location.hash = "tasks";
});

groupByInput.addEventListener("change", renderPendingGroups);

reminderForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  await api("/api/reminder", {
    method: "POST",
    body: JSON.stringify({ time: reminderTimeInput.value }),
  });
  await updateReminderText();
  scheduleReminderTimer();
  await fireDailyReminder();
});

notifyToggle.addEventListener("click", async () => {
  if (!("Notification" in window)) {
    reminderStatus.textContent = "Notifications are not supported in this browser.";
    return;
  }
  const permission = await Notification.requestPermission();
  reminderStatus.textContent =
    permission === "granted" ? "Bell alerts enabled." : "Bell alerts not enabled. In-app reminders still work.";
});

userForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  await api("/api/user", {
    method: "POST",
    body: JSON.stringify({
      name: userNameInput.value.trim(),
      role: userRoleInput.value.trim(),
      email: userEmailInput.value.trim(),
      note: userNoteInput.value.trim(),
    }),
  });
  userSaveStatus.textContent = "Scribe profile saved.";
});

scribeForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!scribeNameInput.value.trim()) return;
  await api("/api/scribes", {
    method: "POST",
    body: JSON.stringify({ name: scribeNameInput.value.trim() }),
  });
  scribeNameInput.value = "";
  await loadAndRender();
});

window.addEventListener("hashchange", () => setRoute(routeFromHash()));

async function boot() {
  dueDateInput.valueAsDate = new Date();
  await Promise.all([loadUserProfile(), updateReminderText(), loadAndRender()]);
  scheduleReminderTimer();
  setRoute(routeFromHash());
}

boot();
