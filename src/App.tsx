/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { db } from "./firebase";
import { collection, addDoc, getDocs, query, where, orderBy, limit, onSnapshot, Timestamp } from "firebase/firestore";
import React, { useState, useEffect } from 'react';
import BarcodeScanner from "./BarcodeScanner";
import { 
  Clock, 
  ChevronRight, 
  Bell, 
  Home, 
  User as UserIcon, 
  Download, 
  Search, 
  ChevronLeft,
  LogOut
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

type Screen = 'login' | 'user' | 'admin';
type Role = 'user' | 'admin';

export default function App() {
  const [currentScreen, setCurrentScreen] = useState<Screen>('login');
  const [role, setRole] = useState<Role>('user');
  const [currentTime, setCurrentTime] = useState(new Date());
  const [showRegister, setShowRegister] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [empId, setEmpId] = useState("");
  const [loginId, setLoginId] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [activeUser, setActiveUser] = useState<null | { id: string; name: string; email: string; role: Role }>(null);
  const [scanFeedback, setScanFeedback] = useState("");
  const [lastScans, setLastScans] = useState<any[]>([]);
  const [totalEmployees, setTotalEmployees] = useState(0);
  const [avgAttendanceRate, setAvgAttendanceRate] = useState(0);
  const [totalWorkHours, setTotalWorkHours] = useState(0);
  const [overtimeHours, setOvertimeHours] = useState(0);
  const [weeklyTrend, setWeeklyTrend] = useState<number[]>([]);
  const [statusDistribution, setStatusDistribution] = useState<{ present: number, absent: number, onLeave: number }>({ present: 0, absent: 0, onLeave: 0 });
  const [users, setUsers] = useState<any[]>([]);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [filteredAttendance, setFilteredAttendance] = useState<any[]>([]);
  const [isLoadingAdmin, setIsLoadingAdmin] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Real-time total employees counter (starts on app load, not just on admin screen)
  useEffect(() => {
    if (currentScreen === 'admin') {
      setIsLoadingAdmin(true);
      setAdminError(null);
      
      // Set up real-time listeners for admin data
      const usersUnsubscribe = onSnapshot(
        collection(db, "users"),
        (snapshot) => {
          const usersData = snapshot.docs.map(doc => {
            const data = doc.data();
            return {
              id: data.id,
              name: data.name,
              email: data.email,
              role: data.role
            };
          });
          console.log('Fetched users:', usersData);
          setUsers(usersData);
          setTotalEmployees(usersData.length);
          setIsLoadingAdmin(false);
        },
        (error) => {
          console.error('Error fetching users:', error);
          setAdminError('Failed to load users data');
          setIsLoadingAdmin(false);
        }
      );

      const attendanceUnsubscribe = onSnapshot(
        collection(db, "attendance"),
        (snapshot) => {
          const attendanceData = snapshot.docs.map(doc => {
            const data = doc.data();
            let timestamp = data.timestamp;
            
            // Handle Firestore Timestamp
            if (timestamp && typeof timestamp.toDate === 'function') {
              timestamp = timestamp.toDate();
            } else if (timestamp instanceof Date) {
              // Already a Date
            } else if (typeof timestamp === 'number') {
              timestamp = new Date(timestamp);
            } else if (timestamp && timestamp.seconds) {
              timestamp = new Date(timestamp.seconds * 1000);
            } else {
              timestamp = new Date();
            }
            
            // Get month from date field or derive from timestamp
            const dateFieldOrTimestamp = data.date || timestamp.toISOString().split('T')[0];
            const monthStr = dateFieldOrTimestamp.substring(0, 7); // YYYY-MM format
            
            return {
              id: doc.id,
              userId: data.userId,
              type: data.type,
              date: data.date || timestamp.toISOString().split('T')[0],
              timestamp: timestamp,
              month: monthStr
            };
          });
          console.log('Fetched attendance:', attendanceData);
          setAttendance(attendanceData);
        },
        (error) => {
          console.error('Error fetching attendance:', error);
          setAdminError('Failed to load attendance data');
        }
      );

      // Cleanup listeners when component unmounts or screen changes
      return () => {
        usersUnsubscribe();
        attendanceUnsubscribe();
      };
    }
  }, [currentScreen]);

  // Filter attendance and calculate stats when data or filters change
  useEffect(() => {
    if (attendance.length >= 0) {
      const selectedMonthStr = `${selectedYear}-${selectedMonth.toString().padStart(2, '0')}`;
      const filtered = attendance.filter(a => a.month && a.month === selectedMonthStr);
      console.log('Filtered attendance for', selectedMonthStr, ':', filtered);
      setFilteredAttendance(filtered);

      // Calculate attendance rate (unique users with IN in selected month)
      const presentUsers = new Set(filtered.filter(a => a.type === 'IN').map(a => a.userId)).size;
      const rate = users.length > 0 ? Math.round((presentUsers / users.length) * 100) : 0;
      console.log('Attendance rate:', rate, '(Present:', presentUsers, '/ Total:', users.length, ')');
      setAvgAttendanceRate(rate);

      // Calculate work hours and overtime
      let totalHours = 0;
      let overtime = 0;
      const userAttendance: { [key: string]: any[] } = {};

      filtered.forEach(a => {
        if (!userAttendance[a.userId]) userAttendance[a.userId] = [];
        userAttendance[a.userId].push(a);
      });

      Object.values(userAttendance).forEach((atts: any[]) => {
        // Sort by timestamp
        atts.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());

        const dailyHours: { [key: string]: { in: Date | null, out: Date | null } } = {};
        atts.forEach(att => {
          const date = att.date;
          if (!dailyHours[date]) dailyHours[date] = { in: null, out: null };
          if (att.type === 'IN') dailyHours[date].in = att.timestamp;
          if (att.type === 'OUT') dailyHours[date].out = att.timestamp;
        });

        Object.values(dailyHours).forEach((day: any) => {
          if (day.in && day.out) {
            const hours = (day.out.getTime() - day.in.getTime()) / (1000 * 60 * 60);
            totalHours += hours;
            if (hours > 8) overtime += hours - 8;
          }
        });
      });

      console.log('Total work hours:', Math.round(totalHours), 'Overtime hours:', Math.round(overtime));
      setTotalWorkHours(Math.round(totalHours));
      setOvertimeHours(Math.round(overtime));

      // Weekly trend: group by week within selected month
      const weeksInMonth = getWeeksInMonth(selectedYear, selectedMonth);
      const weeklyCounts = weeksInMonth.map(week => {
        return filtered.filter(a => {
          const date = new Date(a.date);
          const weekStart = new Date(week.start);
          const weekEnd = new Date(week.end);
          return date >= weekStart && date <= weekEnd && a.type === 'IN';
        }).length;
      });
      setWeeklyTrend(weeklyCounts);

      // Status distribution
      const present = presentUsers;
      const absent = users.length - present;
      console.log('Status distribution - Present:', present, 'Absent:', absent);
      setStatusDistribution({ present, absent, onLeave: 0 });
    }
  }, [attendance, users, selectedYear, selectedMonth]);

  const getWeeksInMonth = (year: number, month: number) => {
    const weeks = [];
    const firstDay = new Date(year, month - 1, 1);
    const lastDay = new Date(year, month, 0);
    let currentWeekStart = new Date(firstDay);

    // Adjust to start of week (Monday)
    const dayOfWeek = currentWeekStart.getDay();
    const diff = currentWeekStart.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
    currentWeekStart.setDate(diff);

    while (currentWeekStart <= lastDay) {
      const weekEnd = new Date(currentWeekStart);
      weekEnd.setDate(currentWeekStart.getDate() + 6);

      weeks.push({
        start: currentWeekStart.toISOString().split('T')[0],
        end: weekEnd.toISOString().split('T')[0]
      });

      currentWeekStart.setDate(currentWeekStart.getDate() + 7);
    }

    return weeks;
  };

  const downloadReport = () => {
    const csvData = filteredAttendance.map(record => {
      const user = users.find(u => u.id === record.userId);
      return {
        'Employee Name': user?.name || 'Unknown',
        'Employee ID': record.userId,
        'Date': record.date,
        'Time': record.timestamp.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true
        }),
        'Status': record.type
      };
    });

    const csvString = [
      Object.keys(csvData[0] || {}).join(','),
      ...csvData.map(row => Object.values(row).map(val => `"${val}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `attendance-report-${selectedYear}-${selectedMonth.toString().padStart(2, '0')}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();

    const rawLoginId = loginId.trim();
    const rawPassword = loginPassword.trim();

    console.log("Login attempt:", { loginId: rawLoginId, loginPassword: rawPassword, selectedRole: role });

    try {
      const snapshot = await getDocs(collection(db, "users"));

      let foundUser: any = null;

      snapshot.forEach((doc) => {
        const user = doc.data();
        console.log("Firestore user:", { id: user.id, email: user.email, role: user.role });

        const storedEmail = (user.email || "").toString().trim().toLowerCase();
        const storedId = (user.id || "").toString().trim().toLowerCase();
        const storedPassword = (user.password || "").toString();
        const storedRole = (user.role || "").toString().toLowerCase();

        const normalizedLoginId = rawLoginId.toLowerCase();

        if (normalizedLoginId === storedEmail || normalizedLoginId === storedId) {
          foundUser = { ...user, _docId: doc.id, storedPassword, storedRole };
        }
      });

      if (!foundUser) {
        console.log("Login failed: invalid email/ID");
        alert("Invalid email/ID");
        return;
      }

      if (foundUser.storedPassword !== rawPassword) {
        console.log("Login failed: wrong password", { expected: foundUser.storedPassword, actual: rawPassword });
        alert("Wrong password");
        return;
      }

      if (foundUser.storedRole !== role) {
        console.log("Login failed: role mismatch", { expected: foundUser.storedRole, selected: role });
        alert("Role mismatch");
        return;
      }

      console.log("Login successful", foundUser);
      setActiveUser({ id: foundUser.id, name: foundUser.name, email: foundUser.email, role: foundUser.role });
      setRole(foundUser.role as Role);
      setCurrentScreen(foundUser.role as Screen);

    } catch (error) {
      console.error("Login error:", error);
      alert("Login error ❌");
    }
  };

  const logout = () => {
    setCurrentScreen('login');
  };
  const handleRegister = async () => {
  try {
    await addDoc(collection(db, "users"), {
      id: empId,
      name,
      email,
      password,
      role,
      createdAt: new Date()
    });

    alert("Registered successfully ✅");
    setShowRegister(false);

  } catch (error) {
    console.error(error);
    alert("Error registering ❌");
  }
};

  const handleScan = async (userId: string) => {
    userId = userId.trim();
    if (!userId) {
      setScanFeedback("Invalid scan");
      return;
    }

    try {
      // Check if user exists
      const usersQuery = query(collection(db, "users"), where("id", "==", userId));
      const userSnapshot = await getDocs(usersQuery);

      if (userSnapshot.empty) {
        setScanFeedback("Invalid Employee ID");
        return;
      }

      // Get today's date
      const today = new Date().toISOString().split('T')[0];
      const month = new Date().toISOString().slice(0, 7);

      // Get last attendance for today
      const attendanceQuery = query(
        collection(db, "attendance"),
        where("userId", "==", userId),
        where("date", "==", today),
        orderBy("timestamp", "desc"),
        limit(1)
      );
      const attendanceSnapshot = await getDocs(attendanceQuery);

      let nextType = "IN";
      if (!attendanceSnapshot.empty) {
        const lastRecord = attendanceSnapshot.docs[0].data();
        nextType = lastRecord.type === "IN" ? "OUT" : "IN";
      }

      // Save attendance
      await addDoc(collection(db, "attendance"), {
        userId,
        type: nextType,
        timestamp: new Date(),
        date: today,
        month
      });

      const timeStr = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
      setScanFeedback(`${userId} Clocked ${nextType} at ${timeStr}`);

      // Update last scans
      const newScan = { userId, type: nextType, time: timeStr };
      setLastScans(prev => [newScan, ...prev.slice(0, 4)]);

    } catch (error) {
      console.error(error);
      setScanFeedback("Error processing scan");
    }
  };

  return (
    <div className="min-h-screen">
      <AnimatePresence mode="wait">
        {currentScreen === 'login' && (
          <motion.div
            key="login"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="min-h-screen flex items-center justify-center bg-office-overlay p-4"
          >
            <div className="w-full max-w-md bg-white shadow-2xl rounded-custom overflow-hidden border border-gray-100">
              <header className="pt-8 pb-6 px-8 text-center bg-white">
                <div className="inline-flex items-center justify-center w-16 h-16 bg-primary-light rounded-full mb-4">
                  <Clock className="h-8 w-8 text-primary" />
                </div>
                <h1 className="text-2xl font-bold text-gray-800">Attendance Portal</h1>
                <p className="text-gray-500 mt-2">Sign in to track your hourly progress</p>
              </header>

              <section className="px-8 pb-8">
                <form onSubmit={handleLogin} className="space-y-6">
                  <div className="flex p-1 bg-gray-100 rounded-custom">
                    <button
                      type="button"
                      onClick={() => setRole('user')}
                      className={`flex-1 py-2 text-sm font-medium transition-colors rounded-custom ${
                        role === 'user' ? 'bg-primary text-white shadow-sm' : 'text-gray-600 hover:text-gray-800'
                      }`}
                    >
                      User
                    </button>
                    <button
                      type="button"
                      onClick={() => setRole('admin')}
                      className={`flex-1 py-2 text-sm font-medium transition-colors rounded-custom ${
                        role === 'admin' ? 'bg-primary text-white shadow-sm' : 'text-gray-600 hover:text-gray-800'
                      }`}
                    >
                      Admin
                    </button>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">Email or Employee ID</label>
                    <input
                      value={loginId}
                      onChange={(e) => setLoginId(e.target.value)}
                      className="w-full px-4 py-3 rounded-custom border border-gray-300 focus:ring-2 focus:ring-primary focus:border-primary outline-none transition-all"
                      placeholder="e.g. EMP-10293 or email@company.com"
                      required
                      type="text"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="block text-sm font-semibold text-gray-700">Password</label>
                      <button type="button" className="text-xs font-medium text-primary hover:underline">Forgot?</button>
                    </div>
                    <input
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      className="w-full px-4 py-3 rounded-custom border border-gray-300 focus:ring-2 focus:ring-primary focus:border-primary outline-none transition-all"
                      placeholder="••••••••"
                      required
                      type="password"
                    />
                  </div>

                  <button
                    className="w-full bg-primary hover:bg-primary-dark text-white font-bold py-3 px-4 rounded-custom transition duration-200 shadow-lg shadow-primary/20 flex items-center justify-center space-x-2"
                    type="submit"
                  >
                    <span>Login to Dashboard</span>
                    <ChevronRight className="h-5 w-5" />
                  </button>

                  <div className="text-center pt-2">
                    <span className="text-sm text-gray-500">Need a portal access?</span>
                    <button
                      type="button"
                      onClick={() => setShowRegister(true)}
                      className="text-sm font-bold text-primary hover:text-primary-dark ml-1 underline-offset-4 hover:underline"
                    >
                      Register New Account
                    </button>
                  </div>
                </form>

                {showRegister && (
                  <section className="mt-6 p-4 border border-gray-200 rounded-custom bg-gray-50">
                    <h3 className="text-lg font-bold mb-4">Register New Account</h3>
                    <form onSubmit={(e) => { e.preventDefault(); handleRegister(); }} className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
                        <input
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          className="w-full px-3 py-2 border rounded-custom"
                          type="text"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                        <input
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="w-full px-3 py-2 border rounded-custom"
                          type="email"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Employee ID</label>
                        <input
                          value={empId}
                          onChange={(e) => setEmpId(e.target.value)}
                          className="w-full px-3 py-2 border rounded-custom"
                          type="text"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
                        <input
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="w-full px-3 py-2 border rounded-custom"
                          type="password"
                          required
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          className="bg-primary text-white px-4 py-2 rounded-custom"
                        >
                          Register
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowRegister(false)}
                          className="bg-gray-200 text-slate-700 px-4 py-2 rounded-custom"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  </section>
                )}
              </section>

              <footer className="bg-gray-50 py-4 px-8 border-t border-gray-100">
                <p className="text-[10px] text-gray-400 text-center uppercase tracking-widest font-semibold">
                  Secure Attendance System © 2023 Enterprise Solutions
                </p>
              </footer>
            </div>
          </motion.div>
        )}

        {currentScreen === 'user' && (
          <motion.div
            key="user"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col min-h-screen bg-slate-50"
          >
            <header className="bg-white border-b border-slate-200 sticky top-0 z-50 px-4 py-3">
              <div className="max-w-md mx-auto flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 bg-primary rounded-custom flex items-center justify-center text-white">
                    <Clock className="w-5 h-5" />
                  </div>
                  <h1 className="font-bold text-lg">WorkSync</h1>
                </div>
                <div className="flex items-center gap-3">
                  <button className="text-slate-500 relative">
                    <Bell className="w-6 h-6" />
                    <span className="absolute top-0 right-0 w-2 h-2 bg-red-500 rounded-full border-2 border-white"></span>
                  </button>
                  <button onClick={logout} className="text-slate-500">
                    <LogOut className="w-6 h-6" />
                  </button>
                </div>
              </div>
            </header>

            <main className="flex-grow max-w-md mx-auto w-full px-4 py-6 flex flex-col gap-6">
              <section className="flex flex-col gap-4">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500 px-1">Scan for Attendance</h2>
                <div className="relative w-full aspect-square bg-slate-200 rounded-custom overflow-hidden border-4 border-white shadow-xl">
                  <BarcodeScanner onScan={handleScan} />
                  <div className="absolute bottom-4 left-0 right-0 text-center px-4">
                    <p className="text-xs text-white font-medium bg-black/50 py-1 px-3 rounded-full inline-block">
                      Scan employee barcode
                    </p>
                  </div>
                </div>
              </section>

              <section className="bg-white p-5 rounded-custom shadow-sm border border-slate-100">
                <div className="flex justify-between items-start mb-6">
                  <div>
                    <p className="text-slate-500 text-sm mb-1">
                      {currentTime.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })}
                    </p>
                    <p className="text-3xl font-bold text-slate-900">
                      {currentTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}
                    </p>
                  </div>
                  <div className="bg-emerald-100 text-emerald-700 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-tight">
                    System Active
                  </div>
                </div>

                <div className="mt-6">
                  {scanFeedback && (
                    <p className="text-sm text-green-600 mb-3">{scanFeedback}</p>
                  )}
                  {lastScans.length > 0 && (
                    <div className="mb-3">
                      <h4 className="text-sm font-medium mb-2">Last 5 Scans:</h4>
                      <ul className="text-xs space-y-1">
                        {lastScans.map((scan, i) => (
                          <li key={i}>{scan.userId} - {scan.type} at {scan.time}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-4 mt-6">
                  <div className="p-4 bg-slate-50 rounded-custom border border-slate-100">
                    <p className="text-xs font-medium text-slate-500 mb-1">Last Action</p>
                    <p className="text-sm font-bold text-slate-900">Clocked Out</p>
                    <p className="text-[10px] text-slate-400">Yesterday, 5:30 PM</p>
                  </div>
                  <div className="p-4 bg-slate-50 rounded-custom border border-slate-100">
                    <p className="text-xs font-medium text-slate-500 mb-1">Today's Hours</p>
                    <p className="text-sm font-bold text-slate-900">0h 0m</p>
                    <p className="text-[10px] text-slate-400">Pending clock-in</p>
                  </div>
                </div>

                <button className="w-full mt-6 bg-primary text-white font-bold py-4 rounded-custom shadow-lg shadow-primary/20 hover:bg-primary-dark transition-colors active:scale-95 duration-100">
                  Manual Clock-In
                </button>
              </section>
            </main>

            <nav className="bg-white border-t border-slate-200 px-4 mt-auto">
              <div className="max-w-md mx-auto grid grid-cols-2 py-2">
                <button className="flex flex-col items-center justify-center py-2 gap-1 text-primary">
                  <Home className="w-6 h-6" />
                  <span className="text-xs font-bold">Home</span>
                </button>
                <button className="flex flex-col items-center justify-center py-2 gap-1 text-slate-400 hover:text-primary transition-colors">
                  <UserIcon className="w-6 h-6" />
                  <span className="text-xs font-medium">Profile</span>
                </button>
              </div>
            </nav>
          </motion.div>
        )}

        {currentScreen === 'admin' && (
          <motion.div
            key="admin"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="min-h-screen flex flex-col bg-slate-50"
          >
            <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between sticky top-0 z-50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-primary rounded-custom flex items-center justify-center text-white font-bold">
                  A
                </div>
                <h1 className="text-xl font-bold tracking-tight">Admin Portal</h1>
              </div>
              <div className="flex items-center gap-4">
                <button className="p-2 text-slate-500 hover:bg-slate-100 rounded-custom">
                  <Bell className="w-6 h-6" />
                </button>
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-slate-200 overflow-hidden">
                    <img
                      alt="Admin Avatar"
                      src="https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=facearea&facepad=2&w=256&h=256&q=80"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <span className="text-sm font-medium hidden sm:inline">{activeUser?.name || 'System Admin'}</span>
                  <button onClick={logout} className="ml-2 text-slate-500 hover:text-red-500">
                    <LogOut className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </header>

            <main className="flex-grow p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-8">
              <section className="flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div>
                  <h2 className="text-3xl font-bold text-slate-900">Monthly Attendance Reports</h2>
                  <p className="text-slate-500 mt-1">Manage and track employee attendance records across departments.</p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-3">
                    <select
                      value={selectedYear}
                      onChange={(e) => setSelectedYear(parseInt(e.target.value))}
                      className="rounded-custom border-slate-300 text-sm focus:ring-primary focus:border-primary p-2 bg-white"
                    >
                      {Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i).map(year => (
                        <option key={year} value={year}>{year}</option>
                      ))}
                    </select>
                    <select
                      value={selectedMonth}
                      onChange={(e) => setSelectedMonth(parseInt(e.target.value))}
                      className="rounded-custom border-slate-300 text-sm focus:ring-primary focus:border-primary p-2 bg-white"
                    >
                      {[
                        { value: 1, label: 'January' },
                        { value: 2, label: 'February' },
                        { value: 3, label: 'March' },
                        { value: 4, label: 'April' },
                        { value: 5, label: 'May' },
                        { value: 6, label: 'June' },
                        { value: 7, label: 'July' },
                        { value: 8, label: 'August' },
                        { value: 9, label: 'September' },
                        { value: 10, label: 'October' },
                        { value: 11, label: 'November' },
                        { value: 12, label: 'December' }
                      ].map(month => (
                        <option key={month.value} value={month.value}>{month.label}</option>
                      ))}
                    </select>
                  </div>
                  <button
                    onClick={downloadReport}
                    className="bg-primary text-white px-4 py-2 rounded-custom font-semibold text-sm flex items-center gap-2 hover:bg-opacity-90 transition-all shadow-sm"
                  >
                    <Download className="w-4 h-4" />
                    Download Report
                  </button>
                </div>
              </section>

              <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {isLoadingAdmin ? (
                  <div className="col-span-full text-center py-12">
                    <div className="inline-flex items-center justify-center w-12 h-12 bg-primary/20 rounded-full mb-4 animate-spin">
                      <Clock className="h-6 w-6 text-primary" />
                    </div>
                    <p className="text-slate-500 mt-2">Loading attendance data...</p>
                  </div>
                ) : adminError ? (
                  <div className="col-span-full bg-red-50 border border-red-200 rounded-custom p-4">
                    <p className="text-red-700 font-medium">{adminError}</p>
                  </div>
                ) : (
                  <>
                    {[
                      { label: 'Total Employees', value: totalEmployees.toString(), change: `${users.length > 0 ? '+' : ''}0 this month`, color: 'text-slate-600' },
                      { label: 'Avg. Attendance Rate', value: `${avgAttendanceRate}%`, change: avgAttendanceRate >= 80 ? '✓ Good' : '⚠ Review Needed', color: avgAttendanceRate >= 80 ? 'text-green-600' : 'text-orange-600' },
                      { label: 'Total Work Hours', value: totalWorkHours.toString(), change: `${totalWorkHours > 0 ? '+' : ''}${Math.round(totalWorkHours / (users.length || 1))} avg/employee`, color: 'text-slate-600' },
                      { label: 'Overtime Hours', value: overtimeHours.toString(), change: overtimeHours > 0 ? `+${(overtimeHours / (users.length || 1)).toFixed(1)} avg/employee` : 'No overtime', color: overtimeHours > 0 ? 'text-blue-600' : 'text-slate-400' },
                    ].map((stat, i) => (
                      <div key={i} className="bg-white p-6 rounded-custom shadow-sm border border-slate-200 hover:shadow-md transition-shadow">
                        <p className="text-sm text-slate-500 font-medium">{stat.label}</p>
                        <p className="text-2xl font-bold mt-2 text-slate-900">{stat.value}</p>
                        <div className={`mt-2 text-xs font-medium ${stat.color}`}>{stat.change}</div>
                      </div>
                    ))}
                  </>
                )}
              </section>

              <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 bg-white p-6 rounded-custom shadow-sm border border-slate-200">
                  <h3 className="font-bold text-slate-800 mb-6">Weekly Attendance Trend</h3>
                  {weeklyTrend.length === 0 ? (
                    <div className="h-64 flex items-center justify-center text-slate-400">
                      <p>No attendance data available for selected period</p>
                    </div>
                  ) : (
                    <>
                      <div className="h-64 w-full flex items-end gap-2 px-2">
                        {weeklyTrend.map((height, i) => {
                          const maxHeight = Math.max(...weeklyTrend) || 1;
                          const normalizedHeight = (height / maxHeight) * 100;
                          return (
                            <div key={i} className="flex-1 bg-primary/20 rounded-t-sm relative group hover:bg-primary/40 transition-all cursor-pointer" style={{ height: `${Math.max(normalizedHeight, 5)}%` }}>
                              <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-slate-800 text-white text-[10px] py-1 px-2 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                                {height}
                              </div>
                              {i === weeklyTrend.length - 1 && <div className="absolute inset-0 bg-primary rounded-t-sm"></div>}
                            </div>
                          );
                        })}
                      </div>
                      <div className="flex justify-between mt-4 text-xs text-slate-400 font-medium px-2">
                        {weeklyTrend.map((_, i) => (
                          <span key={i}>Week {i + 1}</span>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                <div className="bg-white p-6 rounded-custom shadow-sm border border-slate-200">
                  <h3 className="font-bold text-slate-800 mb-6">Status Distribution</h3>
                  {totalEmployees === 0 ? (
                    <div className="flex items-center justify-center h-40 text-slate-400">
                      <p className="text-sm">No employee data</p>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-4">
                      {Object.entries(statusDistribution).map(([status, count]: [string, number]) => {
                        const { present, absent, onLeave } = statusDistribution;
                        const total = present + absent + onLeave || 1;
                        const percentage = Math.round((count / total) * 100);
                        return (
                          <div key={status} className="space-y-2">
                            <div className="flex justify-between text-xs">
                              <span className="font-medium capitalize">{status === 'onLeave' ? 'On Leave' : status}</span>
                              <span className="text-slate-500">{percentage}% ({count})</span>
                            </div>
                            <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                              <div
                                className={`h-full ${
                                  status === 'present' ? 'bg-green-500' :
                                  status === 'absent' ? 'bg-red-500' :
                                  status === 'onLeave' ? 'bg-yellow-500' : 'bg-blue-500'
                                }`}
                                style={{ width: `${percentage}%` }}
                              ></div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <div className="mt-8 pt-6 border-t border-slate-100">
                    <p className="text-xs text-slate-500 italic">Showing data for {selectedMonth}/{selectedYear}. {totalEmployees > 0 ? `${statusDistribution.present} of ${totalEmployees} employees present.` : 'Load data to see details.'}</p>
                  </div>
                </div>
              </section>

              <section className="bg-white rounded-custom shadow-sm border border-slate-200 overflow-hidden">
                <div className="p-6 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <h3 className="font-bold text-lg text-slate-800">Attendance Log</h3>
                  <div className="relative w-full md:w-64">
                    <input
                      className="w-full pl-9 pr-4 py-2 text-sm border border-slate-300 rounded-custom focus:ring-primary focus:border-primary outline-none"
                      placeholder="Search employee..."
                      type="text"
                    />
                    <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                  </div>
                </div>
                <div className="overflow-x-auto">
                  {isLoadingAdmin ? (
                    <div className="p-12 text-center">
                      <div className="inline-flex items-center justify-center w-12 h-12 bg-primary/20 rounded-full mb-4 animate-spin">
                        <Clock className="h-6 w-6 text-primary" />
                      </div>
                      <p className="text-slate-500 mt-2">Loading attendance records...</p>
                    </div>
                  ) : filteredAttendance.length === 0 ? (
                    <div className="p-12 text-center">
                      <p className="text-slate-400">No attendance records for {selectedMonth}/{selectedYear}</p>
                    </div>
                  ) : (
                    <table className="w-full text-left">
                      <thead className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider font-semibold">
                        <tr>
                          <th className="px-6 py-4">Employee Name</th>
                          <th className="px-6 py-4">Employee ID</th>
                          <th className="px-6 py-4">Date</th>
                          <th className="px-6 py-4">Time</th>
                          <th className="px-6 py-4">Status</th>
                          <th className="px-6 py-4">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-sm">
                        {filteredAttendance.slice(0, 10).map((record, i) => {
                          const user = users.find(u => u.id === record.userId);
                          const timeStr = record.timestamp.toLocaleTimeString('en-US', { 
                            hour: '2-digit', 
                            minute: '2-digit', 
                            hour12: true 
                          });
                          const dateStr = new Date(record.date).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric'
                          });

                          return (
                            <tr key={record.id} className="hover:bg-slate-50 transition-colors">
                              <td className="px-6 py-4 font-medium text-slate-900">{user?.name || 'Unknown'}</td>
                              <td className="px-6 py-4 text-slate-500">{record.userId}</td>
                              <td className="px-6 py-4 text-slate-500">{dateStr}</td>
                              <td className="px-6 py-4 text-slate-500">{timeStr}</td>
                              <td className="px-6 py-4">
                                <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                                  record.type === 'IN' ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'
                                }`}>
                                  {record.type}
                                </span>
                              </td>
                              <td className="px-6 py-4 text-primary font-medium cursor-pointer hover:underline">View Details</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
                <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
                  <span className="text-xs text-slate-500">Showing 1 to {Math.min(10, filteredAttendance.length)} of {filteredAttendance.length} entries</span>
                  <div className="flex items-center gap-1">
                    <button className="p-2 border border-slate-300 rounded-custom text-slate-400 hover:bg-white disabled:opacity-50" disabled>
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button className="w-8 h-8 flex items-center justify-center rounded-custom bg-primary text-white text-xs font-bold">1</button>
                    <button className="w-8 h-8 flex items-center justify-center rounded-custom hover:bg-white border border-transparent hover:border-slate-300 text-xs font-medium">2</button>
                    <button className="w-8 h-8 flex items-center justify-center rounded-custom hover:bg-white border border-transparent hover:border-slate-300 text-xs font-medium">3</button>
                    <span className="px-2 text-slate-400 text-xs">...</span>
                    <button className="p-2 border border-slate-300 rounded-custom text-slate-600 hover:bg-white">
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </section>
            </main>

            <footer className="bg-white border-t border-slate-200 py-6 px-6 text-center text-slate-400 text-xs">
              © 2023 Admin Portal • Corporate Monthly Reporting Suite
            </footer>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
