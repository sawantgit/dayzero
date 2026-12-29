"use client";
import { Moon, Sun } from "lucide-react";
import { toggleTheme } from "./prefs";
import { IconButton } from "./ui";
export const ThemeButton = () => <IconButton label="Change theme" side="bottom" onClick={toggleTheme}><Moon size={18} className="dark:hidden" /><Sun size={18} className="hidden dark:block" /></IconButton>;
