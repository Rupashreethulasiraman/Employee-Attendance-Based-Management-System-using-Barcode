# Firestore Query Reference & Data Calculations

This document provides detailed information about Firestore queries and calculations used in your attendance dashboard.

---

## 📊 Database Schema

### users Collection
```javascript
{
  id: "EMP-001",                    // Employee ID (unique)
  name: "John Doe",                  // Employee name
  email: "john@company.com",         // Email address
  password: "hashed_password",       // Stored password (should be hashed in production)
  role: "user" | "admin",            // User role
  createdAt: Timestamp               // Account creation date
}
```

### attendance Collection
```javascript
{
  userId: "EMP-001",                 // Reference to user.id
  type: "IN" | "OUT",                // Clock in or clock out
  timestamp: Timestamp,              // Full datetime
  date: "2026-03-15",               // Date in YYYY-MM-DD format
  month: "2026-03",                 // Month in YYYY-MM format (for filtering)
  // timestamp and date added automatically by server
}
```

---

## 🔍 Firestore Queries

### 1. Fetch All Users
```javascript
// Frontend (Direct Firestore)
const usersUnsubscribe = onSnapshot(
  collection(db, "users"),
  (snapshot) => {
    const usersData = snapshot.docs.map(doc => ({
      id: doc.data().id,
      name: doc.data().name,
      email: doc.data().email,
      role: doc.data().role
    }));
    setUsers(usersData);
  }
);

// Backend API (if using backend)
// GET /api/employees/total
```

### 2. Fetch Attendance for a Time Period
```javascript
// Frontend (Direct Firestore)
const attendanceUnsubscribe = onSnapshot(
  collection(db, "attendance"),
  (snapshot) => {
    const attendanceData = snapshot.docs.map(doc => ({
      id: doc.id,
      userId: doc.data().userId,
      type: doc.data().type,
      date: doc.data().date,
      timestamp: doc.data().timestamp?.toDate() || new Date(),
      month: doc.data().month
    }));
    setAttendance(attendanceData);
  }
);

// Backend API (if using backend)
// GET /api/attendance/log?year=2026&month=3
```

### 3. Fetch Attendance for Specific Month (Filtered)
```javascript
// Frontend
const selectedMonthStr = `${selectedYear}-${selectedMonth.toString().padStart(2, '0')}`;
const filtered = attendance.filter(a => a.month === selectedMonthStr);

// Backend (more efficient for large datasets)
// GET /api/attendance/log?year=2026&month=3
const query = db.collection('attendance')
  .where('month', '==', '2026-03');
```

### 4. Get Attendance for Specific User on Specific Date
```javascript
// For checking last IN/OUT status
const query = db.collection('attendance')
  .where('userId', '==', userId)
  .where('date', '==', today)
  .orderBy('timestamp', 'desc')
  .limit(1);

const snapshot = await getDocs(query);
const lastRecord = snapshot.empty ? null : snapshot.docs[0].data();
```

---

## 📈 Calculation Functions

### Calculation 1: Total Employees
```javascript
const totalEmployees = users.length;

// Display: "Total Employees: 45"
```

### Calculation 2: Average Attendance Rate
```javascript
const calculateAttendanceRate = (attendance, users, monthStr) => {
  // Filter attendance for the month
  const filtered = attendance.filter(a => a.month === monthStr);
  
  // Get unique users who clocked IN
  const presentUsers = new Set(
    filtered
      .filter(record => record.type === 'IN')
      .map(record => record.userId)
  ).size;
  
  // Calculate percentage
  const rate = users.length > 0 
    ? Math.round((presentUsers / users.length) * 100) 
    : 0;
  
  return rate;
};

// Example:
// presentUsers = 40
// totalUsers = 45
// Result: (40/45) * 100 = 88%
```

### Calculation 3: Total Work Hours
```javascript
const calculateWorkHours = (attendance, monthStr) => {
  // Filter attendance for the month
  const filtered = attendance.filter(a => a.month === monthStr);
  
  // Group by user and date
  const userDays = {};
  filtered.forEach(record => {
    const key = `${record.userId}-${record.date}`;
    if (!userDays[key]) userDays[key] = { in: null, out: null };
    
    if (record.type === 'IN') userDays[key].in = record.timestamp;
    if (record.type === 'OUT') userDays[key].out = record.timestamp;
  });
  
  // Calculate hours for each day
  let totalHours = 0;
  Object.values(userDays).forEach((day) => {
    if (day.in && day.out) {
      const milliseconds = day.out.getTime() - day.in.getTime();
      const hours = milliseconds / (1000 * 60 * 60);
      totalHours += hours;
    }
  });
  
  return Math.round(totalHours);
};

// Example:
// User 1: Mon 9:00-17:00 (8h) + Tue 9:00-18:00 (9h) = 17h
// User 2: Mon 9:00-17:00 (8h) + Tue 10:00-17:00 (7h) = 15h
// Result: 17 + 15 = 32 hours
```

### Calculation 4: Overtime Hours
```javascript
const calculateOvertimeHours = (attendance, monthStr) => {
  const filtered = attendance.filter(a => a.month === monthStr);
  
  // Group by user and date (same as above)
  const userDays = {};
  filtered.forEach(record => {
    const key = `${record.userId}-${record.date}`;
    if (!userDays[key]) userDays[key] = { in: null, out: null };
    if (record.type === 'IN') userDays[key].in = record.timestamp;
    if (record.type === 'OUT') userDays[key].out = record.timestamp;
  });
  
  // Calculate overtime (hours > 8 per day)
  let overtimeHours = 0;
  Object.values(userDays).forEach((day) => {
    if (day.in && day.out) {
      const milliseconds = day.out.getTime() - day.in.getTime();
      const hours = milliseconds / (1000 * 60 * 60);
      if (hours > 8) {
        overtimeHours += (hours - 8);
      }
    }
  });
  
  return Math.round(overtimeHours);
};

// Example:
// User 1: Mon 9:00-18:00 (9h) → 1h overtime
// User 1: Tue 9:00-17:00 (8h) → 0h overtime
// User 2: Mon 9:00-19:00 (10h) → 2h overtime
// Result: 1 + 0 + 2 = 3 hours overtime
```

### Calculation 5: Weekly Trend
```javascript
const calculateWeeklyTrend = (attendance, year, month) => {
  // Get all weeks in the month
  const weeks = getWeeksInMonth(year, month);
  
  // For each week, count unique users with IN records
  const weeklyCounts = weeks.map(week => {
    const uniqueUsersPerWeek = new Set(
      attendance
        .filter(record => {
          const date = new Date(record.date);
          const weekStart = new Date(week.start);
          const weekEnd = new Date(week.end);
          return date >= weekStart 
            && date <= weekEnd 
            && record.type === 'IN';
        })
        .map(record => record.userId)
    ).size;
    
    return uniqueUsersPerWeek;
  });
  
  return weeklyCounts;
};

// Example (March 2026):
// Week 1 (Mar 1-7): 42 employees present
// Week 2 (Mar 8-14): 38 employees present
// Week 3 (Mar 15-21): 41 employees present
// Week 4 (Mar 22-28): 39 employees present
// Result: [42, 38, 41, 39]
```

### Calculation 6: Status Distribution
```javascript
const calculateStatusDistribution = (attendance, users, monthStr) => {
  const filtered = attendance.filter(a => a.month === monthStr);
  
  // Get unique users who clocked IN
  const presentUsersSet = new Set(
    filtered
      .filter(record => record.type === 'IN')
      .map(record => record.userId)
  );
  
  const present = presentUsersSet.size;
  const absent = users.length - present;
  const onLeave = 0; // Would need separate leave management
  
  return { present, absent, onLeave };
};

// Example:
// totalEmployees = 45
// presentUsers = 40
// Result: { present: 40, absent: 5, onLeave: 0 }
```

---

## 🛠️ Helper Functions

### Week Calculation
```javascript
const getWeeksInMonth = (year, month) => {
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

// Example for March 2026:
// [
//   { start: "2026-02-23", end: "2026-03-01" },
//   { start: "2026-03-02", end: "2026-03-08" },
//   { start: "2026-03-09", end: "2026-03-15" },
//   { start: "2026-03-16", end: "2026-03-22" },
//   { start: "2026-03-23", end: "2026-03-29" },
//   { start: "2026-03-30", end: "2026-04-05" }
// ]
```

### Timestamp Handling
```javascript
// Convert Firestore Timestamp to JavaScript Date
let timestamp = data.timestamp;

if (timestamp && typeof timestamp.toDate === 'function') {
  // Firestore Timestamp
  timestamp = timestamp.toDate();
} else if (timestamp instanceof Date) {
  // Already a Date
} else if (typeof timestamp === 'number') {
  // Unix timestamp (milliseconds)
  timestamp = new Date(timestamp);
} else if (timestamp && timestamp.seconds) {
  // Firestore Timestamp object format
  timestamp = new Date(timestamp.seconds * 1000);
} else {
  // Fallback
  timestamp = new Date();
}

// Format for display
const dateStr = timestamp.toLocaleDateString('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric'
});

const timeStr = timestamp.toLocaleTimeString('en-US', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: true
});

// Examples:
// dateStr: "Mar 15, 2026"
// timeStr: "02:45 PM"
```

---

## 💾 Firestore Best Practices

### 1. Create Indexes for Filtered Queries
For the query: `where('month', '==', '2026-03')`

```
Collection: attendance
Field: month (Ascending)
Status: Enabled
```

### 2. Data Structure Operations
```javascript
// ✅ Good: Separate month field for easy filtering
{
  userId: "EMP-001",
  type: "IN",
  timestamp: Timestamp,
  date: "2026-03-15",
  month: "2026-03"  // Used for filtering
}

// ❌ Avoid: Parsing month from timestamp every time
// Too expensive with large datasets
```

### 3. Batch Operations
```javascript
// For inserting multiple records
const batch = writeBatch(db);

records.forEach(record => {
  const docRef = doc(collection(db, 'attendance'));
  batch.set(docRef, record);
});

await batch.commit();
```

### 4. Real-time Listeners Optimization
```javascript
// ✅ Good: Set up listeners only when needed
useEffect(() => {
  if (currentScreen === 'admin') {
    const unsubscribe = onSnapshot(collection(db, 'attendance'), ...);
    return () => unsubscribe();
  }
}, [currentScreen]);

// ❌ Avoid: Always running listeners
useEffect(() => {
  // This runs even on login screen, wasting resources
  onSnapshot(collection(db, 'attendance'), ...);
}, []);
```

### 5. Query Performance Tips
```javascript
// ✅ Filter on database (server-side)
where('month', '==', '2026-03')

// ❌ Filter in application (client-side)
getAllAttendance().then(data => 
  data.filter(a => a.month === '2026-03')
);
```

---

## 🔐 Security Considerations

### Current Setup Issues
⚠️ Your current setup has security concerns:

```javascript
// ❌ Passwords stored in plain text
// ❌ No authentication
// ❌ All data readable by anyone with access
```

### Recommended Firebase Security Rules
```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId} {
      allow read, write: if request.auth.uid == userId || 
                           get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'admin';
    }
    
    match /attendance/{document=**} {
      allow read: if request.auth.uid != null;
      allow write: if request.auth.uid != null && 
                      get(/databases/$(database)/documents/users/$(request.auth.uid)).data.role == 'admin';
    }
  }
}
```

### Production Improvements
1. Use Firebase Authentication
2. Hash passwords with bcrypt
3. Implement proper security rules
4. Add audit logging
5. Use environment variables for sensitive data
6. Enable HTTPS only
7. Add rate limiting

---

## 📊 Data Migration Example

If migrating from another system:

```javascript
// Script to insert data into Firestore
const migrateAttendanceData = async (csvData) => {
  const batch = writeBatch(db);
  
  csvData.forEach((row) => {
    const attendanceRef = doc(collection(db, 'attendance'));
    
    batch.set(attendanceRef, {
      userId: row.employeeId,
      type: row.status === 'in' ? 'IN' : 'OUT',
      timestamp: new Date(row.dateTime),
      date: row.dateTime.split('T')[0],
      month: row.dateTime.slice(0, 7)
    });
  });
  
  await batch.commit();
};
```

---

## 🚀 Performance Optimization

### Lazy Loading
```javascript
// Load only current month's data initially
const [filteredAttendance, setFilteredAttendance] = useState([]);

useEffect(() => {
  // Only fetch when month changes
  fetchAttendanceForMonth(selectedYear, selectedMonth);
}, [selectedYear, selectedMonth]);
```

### Pagination
```javascript
// Display 10 records per page instead of all
const pageLimits = [10, 20, 50];
const currentPage = 1;

const paginatedRecords = filteredAttendance.slice(
  (currentPage - 1) * 10,
  currentPage * 10
);
```

### Caching
```javascript
// Cache previous month's data
const [dataCache, setDataCache] = useState({});

const getCachedData = async (year, month) => {
  const key = `${year}-${month}`;
  
  if (dataCache[key]) {
    return dataCache[key];
  }
  
  const data = await fetchData(year, month);
  setDataCache(prev => ({ ...prev, [key]: data }));
  return data;
};
```

---

**Last Updated:** March 29, 2026
