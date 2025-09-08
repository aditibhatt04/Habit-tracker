import React, { useState, useEffect } from "react";
import { openDB } from "idb";
import { Bar } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from "chart.js";

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

// Initialize IndexedDB
const initDB = async () => {
  return openDB("habit-tracker", 1, {
    upgrade(db) {
      if (!db.objectStoreNames.contains("habits")) {
        db.createObjectStore("habits", { keyPath: "id", autoIncrement: true });
      }
    },
  });
};

// Utility: calculate streaks
const calculateStreaks = (dates) => {
  if (!dates || dates.length === 0) return { current: 0, longest: 0 };
  const sortedDates = dates
    .map((d) => new Date(d))
    .sort((a, b) => a - b)
    .map((d) => d.toDateString());

  let longest = 1;
  let current = 1;
  let maxStreak = 1;

  for (let i = 1; i < sortedDates.length; i++) {
    const prev = new Date(sortedDates[i - 1]);
    const curr = new Date(sortedDates[i]);
    const diff = (curr - prev) / (1000 * 60 * 60 * 24);

    if (diff === 1) {
      current++;
      maxStreak = Math.max(maxStreak, current);
    } else if (diff > 1) {
      current = 1;
    }
  }

  const today = new Date().toDateString();
  const lastDate = sortedDates[sortedDates.length - 1];
  if (lastDate !== today) {
    current = 0;
  }

  longest = maxStreak;
  return { current, longest };
};

// Utility: last 7 days progress
const getLast7DaysData = (completedDates) => {
  const today = new Date();
  let labels = [];
  let data = [];

  for (let i = 6; i >= 0; i--) {
    const day = new Date(today);
    day.setDate(today.getDate() - i);
    const dayStr = day.toDateString();
    labels.push(day.toLocaleDateString("en-US", { weekday: "short" }));
    data.push(completedDates.includes(dayStr) ? 1 : 0);
  }

  return {
    labels,
    datasets: [
      {
        label: "Completion",
        data,
        backgroundColor: "rgba(59, 130, 246, 0.7)",
      },
    ],
  };
};

export default function App() {
  const [habits, setHabits] = useState([]);
  const [newHabit, setNewHabit] = useState("");

  useEffect(() => {
    loadHabits();
    registerServiceWorker();
  }, []);

  const loadHabits = async () => {
    const db = await initDB();
    const tx = db.transaction("habits", "readonly");
    const store = tx.objectStore("habits");
    const allHabits = await store.getAll();
    setHabits(allHabits);
  };

  const addHabit = async (e) => {
    e.preventDefault();
    if (!newHabit.trim()) return;
    const db = await initDB();
    const tx = db.transaction("habits", "readwrite");
    const store = tx.objectStore("habits");
    await store.add({ name: newHabit, createdAt: new Date(), completedDates: [] });
    await loadHabits();
    setNewHabit("");
  };

  const toggleHabit = async (habit) => {
    const today = new Date().toDateString();
    const db = await initDB();
    const tx = db.transaction("habits", "readwrite");
    const store = tx.objectStore("habits");
    let updatedHabit = { ...habit };
    if (updatedHabit.completedDates.includes(today)) {
      updatedHabit.completedDates = updatedHabit.completedDates.filter(
        (d) => d !== today
      );
    } else {
      updatedHabit.completedDates.push(today);
    }
    await store.put(updatedHabit);
    await loadHabits();
  };

  // Register Service Worker
  const registerServiceWorker = () => {
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", () => {
        navigator.serviceWorker
          .register("/service-worker.js")
          .then((reg) => console.log("Service Worker registered:", reg.scope))
          .catch((err) => console.error("Service Worker registration failed:", err));
      });
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 p-6 flex flex-col items-center">
      <h1 className="text-3xl font-bold mb-6">Habit Tracker</h1>

      {/* Add Habit Form */}
      <form onSubmit={addHabit} className="flex mb-4 gap-2">
        <input
          type="text"
          value={newHabit}
          onChange={(e) => setNewHabit(e.target.value)}
          placeholder="Enter a new habit"
          className="p-2 border rounded w-64"
        />
        <button
          type="submit"
          className="bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600"
        >
          Add
        </button>
      </form>

      {/* Habit List */}
      <div className="w-full max-w-md space-y-4">
        {habits.length === 0 ? (
          <p className="text-gray-500">No habits added yet.</p>
        ) : (
          habits.map((habit) => {
            const streaks = calculateStreaks(habit.completedDates);
            const chartData = getLast7DaysData(habit.completedDates);
            return (
              <div
                key={habit.id}
                className="bg-white shadow p-4 rounded"
              >
                <div className="flex justify-between items-center mb-2">
                  <span className="text-lg font-semibold">{habit.name}</span>
                  <button
                    onClick={() => toggleHabit(habit)}
                    className={`px-3 py-1 rounded text-sm font-medium ${habit.completedDates.includes(
                      new Date().toDateString()
                    )
                      ? "bg-green-500 text-white"
                      : "bg-gray-300 text-black"}`}
                  >
                    {habit.completedDates.includes(new Date().toDateString())
                      ? "Done"
                      : "Mark"}
                  </button>
                </div>
                <div className="text-sm text-gray-600 mb-2">
                  Current streak: {streaks.current} days | Longest streak: {streaks.longest} days
                </div>
                <div className="h-32">
                  <Bar data={chartData} options={{ responsive: true, plugins: { legend: { display: false } }, scales: { y: { ticks: { stepSize: 1 } } } }} />
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}