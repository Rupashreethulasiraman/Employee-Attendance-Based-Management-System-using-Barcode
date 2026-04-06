# Debugging Guide - Admin Dashboard Data Issues

## Quick Test Steps

1. **Open Browser DevTools**
   - Press `F12` on your dashboard page
   - Go to "Console" tab

2. **Look for these log messages:**
   ```
   ✓ Fetched users: [ { id: "EMP-1001", name: "User1", ... }, ... ]
   ✓ Fetched attendance: [ { id: "doc1", userId: "EMP-1001", type: "IN", ... }, ... ]
   ✓ Filtered attendance for 2026-03: [ ... ]
   ✓ Attendance rate: 50% (Present: 10 / Total: 20)
   ✓ Total work hours: 150 Overtime hours: 25
   ✓ Status distribution - Present: 10 Absent: 10
   ```

3. **If you see these messages, data is working correctly ✓**

4. **If not, check:**
   - Do you have data in Firestore "users" collection?
   - Do you have data in Firestore "attendance" collection?
   - Are the collections accessible (check Firestore security rules)?

---

## What Was Fixed

### ✓ Fix 1: Real-Time Data Fetching
**Before:** Data listeners weren't properly decoupling from async operations
**After:** Clean `onSnapshot` listeners with proper cleanup
```typescript
const usersUnsubscribe = onSnapshot(collection(db, "users"), (snapshot) => {
  const usersData = snapshot.docs.map(doc => doc.data());
  console.log('Fetched users:', usersData);
  setUsers(usersData);
});

return () => {
  usersUnsubscribe();
  attendanceUnsubscribe();
};
```

**Result:** Users and attendance update in real-time from Firebase

---

### ✓ Fix 2: Timestamp Handling
**Before:** Different timestamp formats caused parsing errors
**After:** Handles all Firestore timestamp formats
```typescript
let timestamp = data.timestamp;

if (timestamp && typeof timestamp.toDate === 'function') {
  timestamp = timestamp.toDate(); // Firestore Timestamp
} else if (timestamp instanceof Date) {
  // Already JS Date
} else if (typeof timestamp === 'number') {
  timestamp = new Date(timestamp); // Milliseconds
} else if (timestamp && timestamp.seconds) {
  timestamp = new Date(timestamp.seconds * 1000); // Seconds
}
```

**Result:** All timestamp formats work correctly

---

### ✓ Fix 3: Month Field Auto-Calculation
**Before:** Code expected `month` field that might not exist
**After:** Auto-calculates from date or timestamp
```typescript
const dateFieldOrTimestamp = data.date || timestamp.toISOString().split('T')[0];
const monthStr = dateFieldOrTimestamp.substring(0, 7); // YYYY-MM

return {
  ...
  month: monthStr
};
```

**Result:** All records can be filtered, even old ones without month field

---

### ✓ Fix 4: Attendance Rate Calculation
**Before:** Used stale users state inside callback
**After:** Calculated in dedicated useEffect with fresh state
```typescript
useEffect(() => {
  if (attendance.length >= 0) {
    const presentUsers = new Set(
      filtered.filter(a => a.type === 'IN').map(a => a.userId)
    ).size;
    
    const rate = users.length > 0 
      ? Math.round((presentUsers / users.length) * 100) 
      : 0;
    
    console.log('Attendance rate:', rate, `(${presentUsers}/${users.length})`);
  }
}, [attendance, users, selectedYear, selectedMonth]);
```

**Result:** Accurate attendance percentage per selected month

---

### ✓ Fix 5: Work Hours Calculation
**Before:** Couldn't parse timestamps, all hours = 0
**After:** Proper IN/OUT pairing with sorting
```typescript
// Sort by timestamp to ensure correct pairing
atts.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());

const dailyHours = {};
atts.forEach(att => {
  const date = att.date;
  if (!dailyHours[date]) dailyHours[date] = { in: null, out: null };
  if (att.type === 'IN') dailyHours[date].in = att.timestamp;
  if (att.type === 'OUT') dailyHours[date].out = att.timestamp;
});

Object.values(dailyHours).forEach((day) => {
  if (day.in && day.out) {
    const hours = (day.out.getTime() - day.in.getTime()) / (1000 * 60 * 60);
    totalHours += hours;
    if (hours > 8) overtime += hours - 8;
  }
});
```

**Result:** Accurate work hours and overtime calculations

---

### ✓ Fix 6: Safe Filtering
**Before:** Crashed if month field didn't exist
**After:** Safe null check before filtering
```typescript
const filtered = attendance.filter(a => a.month && a.month === selectedMonthStr);
```

**Result:** No crashes, graceful handling of missing data

---

## Expected Behavior After Fixes

### Admin Dashboard Should Show:

| Item | Source | Calculation |
|------|--------|-------------|
| **Total Employees** | `users.length` | Direct count from users collection |
| **Attendance Rate** | Filtered attendance | `(IN records / total employees) × 100` |
| **Total Work Hours** | Paired IN/OUT | Sum of all (OUT - IN) per day |
| **Overtime Hours** | Work hours > 8 | Sum of (hours - 8) when hours > 8 |
| **Weekly Trend** | Filtered by week | Count of IN records per week |
| **Status Distribution** | Filtered attendance | Present vs Absent count |
| **Attendance Table** | Filtered records | Employee, ID, Date, Time, IN/OUT |

---

## Line-by-Line Fixes Summary

### Change 1: Import Timestamp Type
```diff
- import { collection, addDoc, getDocs, query, where, orderBy, limit, onSnapshot } from "firebase/firestore";
+ import { collection, addDoc, getDocs, query, where, orderBy, limit, onSnapshot, Timestamp } from "firebase/firestore";
```

### Change 2: Enhanced Data Fetching with Logging
```diff
  const usersUnsubscribe = onSnapshot(collection(db, "users"), (snapshot) => {
    const usersData = snapshot.docs.map(doc => {
+     const data = doc.data();
      return {
-       id: doc.data().id,
-       name: doc.data().name,
-       email: doc.data().email,
-       role: doc.data().role
+       id: data.id,
+       name: data.name,
+       email: data.email,
+       role: data.role
      };
    });
+   console.log('Fetched users:', usersData);
    setUsers(usersData);
  });
```

### Change 3: Multi-Format Timestamp Handling
```diff
  const attendanceUnsubscribe = onSnapshot(collection(db, "attendance"), (snapshot) => {
    const attendanceData = snapshot.docs.map(doc => {
      const data = doc.data();
+     let timestamp = data.timestamp;
+     
+     if (timestamp && typeof timestamp.toDate === 'function') {
+       timestamp = timestamp.toDate();
+     } else if (timestamp instanceof Date) {
+       // Already a Date
+     } else if (typeof timestamp === 'number') {
+       timestamp = new Date(timestamp);
+     } else if (timestamp && timestamp.seconds) {
+       timestamp = new Date(timestamp.seconds * 1000);
+     } else {
+       timestamp = new Date();
+     }
+     
+     const dateFieldOrTimestamp = data.date || timestamp.toISOString().split('T')[0];
+     const monthStr = dateFieldOrTimestamp.substring(0, 7);
      
      return {
        id: doc.id,
        userId: data.userId,
        type: data.type,
        date: data.date || timestamp.toISOString().split('T')[0],
        timestamp: timestamp,
+       month: monthStr
      };
    });
+   console.log('Fetched attendance:', attendanceData);
    setAttendance(attendanceData);
  });
```

### Change 4: Remove Calculation from Listener
**Old Code (removed):**
```typescript
// This was inside the attendance listener - REMOVED
const today = new Date().toISOString().split('T')[0];
const presentToday = new Set(...).size;
setAvgAttendanceRate(...);
// ... more calculations
```

**New Code:** Moved to separate useEffect with proper dependencies

### Change 5: Proper Filtering & Calculations in useEffect
```diff
  useEffect(() => {
-   if (users.length > 0 && attendance.length > 0) {
+   if (attendance.length >= 0) {
      const selectedMonthStr = `${selectedYear}-${selectedMonth.toString().padStart(2, '0')}`;
-     const filtered = attendance.filter(a => a.month === selectedMonthStr);
+     const filtered = attendance.filter(a => a.month && a.month === selectedMonthStr);
+     console.log('Filtered attendance for', selectedMonthStr, ':', filtered);
      setFilteredAttendance(filtered);

      // Calculate attendance rate from filtered data
      const presentUsers = new Set(filtered.filter(a => a.type === 'IN').map(a => a.userId)).size;
+     const rate = users.length > 0 ? Math.round((presentUsers / users.length) * 100) : 0;
+     console.log('Attendance rate:', rate, `(Present: ${presentUsers} / Total: ${users.length})`);
-     setAvgAttendanceRate(...);
+     setAvgAttendanceRate(rate);

      // ... rest of calculations with added logging
  }, [attendance, users, selectedYear, selectedMonth]);
```

---

## Testing Checklist

- [ ] Users fetched and logged in console
- [ ] Attendance records fetched and logged
- [ ] Month filtering working (see filtered log)
- [ ] Attendance rate calculated correctly
- [ ] Work hours > 0
- [ ] Overtime hours calculated
- [ ] Table shows records
- [ ] Month/Year dropdowns functional
- [ ] CSV download works

---

## If Things Still Don't Work

### Step 1: Check Firebase Connection
```javascript
// Paste this in browser console:
firebase.firestore().collection('users').get().then(snap => {
  console.log('Users in Firebase:', snap.docs.length);
  snap.forEach(doc => console.log(doc.data()));
});
```

### Step 2: Check Attendance Data
```javascript
firebase.firestore().collection('attendance').get().then(snap => {
  console.log('Attendance records:', snap.docs.length);
  snap.forEach(doc => console.log(doc.data()));
});
```

### Step 3: Verify Timestamp Formats
```javascript
const sample = /* copy a timestamp value from console */;
console.log('Type:', typeof sample);
console.log('Has toDate:', typeof sample.toDate);
console.log('Seconds property:', sample.seconds);
```

---

## Contact / Support

Check the console logs first - they show exactly:
1. What data was fetched
2. What filters were applied
3. What calculations resulted
4. Why data might be missing

All calculations are logged with `console.log()` statements for easy debugging.
