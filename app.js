const STORAGE_KEY = "taskmaster.tasks.v2";
const REMINDER_KEY = "taskmaster.reminder.v1";
const LAST_NOTIFIED_KEY = "taskmaster.lastReminderDate.v1";
const USER_KEY = "taskmaster.user.v1";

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

const pages = document.querySelectorAll(".page");
const navLinks = document.querySelectorAll(".nav-link");

let reminderTimerId;

function loadTasks() {
  return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
}

function saveTasks(tasks) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function loadReminder() {
  return JSON.parse(localStorage.getItem(REMINDER_KEY) || "null");
}

function saveReminder(reminder) {
  localStorage.setItem(REMINDER_KEY, JSON.stringify(reminder));
}

function loadUser() {
  return JSON.parse(localStorage.getItem(USER_KEY) || "{}");
}

function saveUser(user) {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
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
    if (!map.has(groupKey)) {
      map.set(groupKey, []);
    }
    map.get(groupKey).push(task);
  });
  return [...map.entries()].sort(([a], [b]) => String(a).localeCompare(String(b)));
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
    ownerField.value = task.owner;
    statusField.value = task.status;

    ownerField.addEventListener("change", (event) => {
      updateTask(task.id, { owner: event.target.value.trim() || "Unassigned" });
    });

    statusField.addEventListener("change", (event) => {
      updateTask(task.id, { status: event.target.value });
    });

    deleteBtn.addEventListener("click", () => {
      const tasks = loadTasks().filter((existingTask) => existingTask.id !== task.id);
      saveTasks(tasks);
      render();
    });

    listElement.appendChild(item);
  });
}

function renderPendingGroups() {
  pendingGroups.innerHTML = "";
  const allTasks = loadTasks().sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const pending = allTasks.filter((task) => task.status !== "done");

  if (!pending.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "No pending quests. The realm rests easy.";
    pendingGroups.appendChild(empty);
    return;
  }

  const key = groupByInput.value;
  const groups = groupedTasks(pending, key);

  groups.forEach(([value, tasks]) => {
    const card = document.createElement("section");
    card.className = "group-card";

    const heading = document.createElement("h3");
    heading.textContent = `${groupLabel(key, value)} (${tasks.length})`;

    const list = document.createElement("ul");
    list.className = "task-list";
    renderTaskItems(list, tasks);

    card.appendChild(heading);
    card.appendChild(list);
    pendingGroups.appendChild(card);
  });
}

function updateTask(id, patch) {
  const tasks = loadTasks().map((task) => (task.id === id ? { ...task, ...patch } : task));
  saveTasks(tasks);
  render();
}

function renderUserStats() {
  const tasks = loadTasks();
  const pending = tasks.filter((task) => task.status !== "done").length;
  const done = tasks.filter((task) => task.status === "done").length;

  userStats.innerHTML = "";
  [
    `Total quests: ${tasks.length}`,
    `Pending quests: ${pending}`,
    `Completed quests: ${done}`,
  ].forEach((text) => {
    const li = document.createElement("li");
    li.className = "task-item";
    li.textContent = text;
    userStats.appendChild(li);
  });
}

function renderUserProfile() {
  const user = loadUser();
  userNameInput.value = user.name || "";
  userRoleInput.value = user.role || "";
  userEmailInput.value = user.email || "";
  userNoteInput.value = user.note || "";
}

function render() {
  renderPendingGroups();
  renderUserStats();
}

function reminderSummary(tasks) {
  const due = tasks.filter((task) => task.status !== "done");
  if (!due.length) {
    return "All clear! No unfinished quests remain.";
  }
  const titles = due.slice(0, 3).map((task) => task.title).join(", ");
  const overflow = due.length > 3 ? ` +${due.length - 3} more` : "";
  return `${due.length} quests need attention: ${titles}${overflow}`;
}

function updateReminderText() {
  const reminder = loadReminder();
  if (!reminder) {
    reminderStatus.textContent = "No daily herald scheduled yet.";
    return;
  }
  reminderTimeInput.value = reminder.time;
  reminderStatus.textContent = `Daily herald set for ${reminder.time}.`;
}

function scheduleReminderTimer() {
  clearTimeout(reminderTimerId);
  const reminder = loadReminder();
  if (!reminder) return;

  const now = new Date();
  const [hours, minutes] = reminder.time.split(":").map(Number);
  const next = new Date(now);
  next.setHours(hours, minutes, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);

  const delay = next.getTime() - now.getTime();
  reminderTimerId = setTimeout(() => {
    fireDailyReminder();
    scheduleReminderTimer();
  }, delay);
}

function maybeSendNotification(message) {
  if (!("Notification" in window)) return;
  if (Notification.permission === "granted") {
    new Notification("Task Master Daily Herald", { body: message });
  }
}

function fireDailyReminder() {
  const today = new Date().toISOString().slice(0, 10);
  if (localStorage.getItem(LAST_NOTIFIED_KEY) === today) return;

  const user = loadUser();
  const prefix = user.note ? `${user.note}: ` : "";
  const summary = `${prefix}${reminderSummary(loadTasks())}`;
  reminderStatus.textContent = summary;
  maybeSendNotification(summary);
  localStorage.setItem(LAST_NOTIFIED_KEY, today);
}

function setRoute(routeName) {
  const route = ["tasks", "add", "user"].includes(routeName) ? routeName : "tasks";
  pages.forEach((page) => {
    page.classList.toggle("active", page.dataset.page === route);
  });
  navLinks.forEach((link) => {
    link.classList.toggle("active", link.dataset.route === route);
  });
}

function routeFromHash() {
  return window.location.hash.replace("#", "") || "tasks";
}

taskForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const tasks = loadTasks();
  tasks.push({
    id: crypto.randomUUID(),
    title: titleInput.value.trim(),
    owner: ownerInput.value.trim(),
    status: statusInput.value,
    dueDate: dueDateInput.value,
  });

  saveTasks(tasks);
  taskForm.reset();
  statusInput.value = "todo";
  dueDateInput.valueAsDate = new Date();
  render();
  window.location.hash = "tasks";
});

groupByInput.addEventListener("change", () => {
  renderPendingGroups();
});

reminderForm.addEventListener("submit", (event) => {
  event.preventDefault();
  saveReminder({ time: reminderTimeInput.value });
  updateReminderText();
  scheduleReminderTimer();
  fireDailyReminder();
});

notifyToggle.addEventListener("click", async () => {
  if (!("Notification" in window)) {
    reminderStatus.textContent = "Notifications are not supported in this browser.";
    return;
  }
  const permission = await Notification.requestPermission();
  reminderStatus.textContent =
    permission === "granted"
      ? "Bell alerts enabled."
      : "Bell alerts not enabled. In-app reminders still work.";
});

userForm.addEventListener("submit", (event) => {
  event.preventDefault();
  saveUser({
    name: userNameInput.value.trim(),
    role: userRoleInput.value.trim(),
    email: userEmailInput.value.trim(),
    note: userNoteInput.value.trim(),
  });
  userSaveStatus.textContent = "Scribe profile saved.";
});

window.addEventListener("hashchange", () => {
  setRoute(routeFromHash());
});

function boot() {
  dueDateInput.valueAsDate = new Date();
  renderUserProfile();
  updateReminderText();
  render();
  scheduleReminderTimer();
  fireDailyReminder();
  setRoute(routeFromHash());
}

boot();
