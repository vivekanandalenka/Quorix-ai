"use client";
import { Moon, Sun } from "lucide-react";

export default function ThemeToggle() {
  const toggle = () => {
    const dark = document.documentElement.classList.toggle("dark");
    localStorage.setItem("quorix:theme", dark ? "dark" : "light");
  };
  return (
    <button onClick={toggle} title="Toggle theme" className="p-2 rounded-lg hover:bg-gray-200 dark:hover:bg-zinc-800">
      <Sun className="w-4 h-4 hidden dark:block" /><Moon className="w-4 h-4 dark:hidden" />
    </button>
  );
}
