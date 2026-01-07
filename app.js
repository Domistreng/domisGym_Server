//#region header
const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');

const { DateTime } = require('luxon');

const app = express();
app.use(cors());
app.use(express.json());

const db = new sqlite3.Database('./gymlog.db', (err) => {
  if (err) console.error('DB Connection error:', err.message);
  else console.log('Connected to SQLite database.');
});

//#endregion

//#region (easy) functions

// Middleware to require UserID in params, query, or body
function requireUserId(req, res, next) {
  const userId = req.params.userId || req.body.UserID || req.query.userId;
  if (!userId) return res.status(401).json({ error: 'User not authenticated' });
  req.userId = userId;
  next();
}

//#endregion

//#region post apis

// User login
app.post('/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Username and password required' });

  db.get('SELECT * FROM users WHERE Username = ? AND Password = ?', [username, password], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!row) return res.status(401).json({ error: 'Invalid username or password' });
    res.json({ UserID: row.UserID, Username: row.Username });
  });
});

// Set todays workout schedule
app.post('/setWorkoutToday/:userId', requireUserId, (req, res) => {
  console.log('test234')
  const userId = req.userId;
  const {
    workoutSchedule
  } = req.body;

  const dateTime = new Date().toISOString(); 
  const sql = `
    UPDATE workout_schedule 
    SET
      MondayMuscleGroup    = ?,
      TuesdayMuscleGroup   = ?,
      WednesdayMuscleGroup = ?,
      ThursdayMuscleGroup  = ?,
      FridayMuscleGroup    = ?,
      SaturdayMuscleGroup  = ?,
      SundayMuscleGroup    = ?
    WHERE UserID = ?
  `;
  db.run(sql, [workoutSchedule, workoutSchedule, workoutSchedule, workoutSchedule, workoutSchedule, workoutSchedule, workoutSchedule, userId], function(err) {
    if (err) return res.status(500).json({ success: false, message: err.message });
    res.json({ success: true, insertedId: this.changes });
  });
  
})

// Delete workout log
app.post('/deleteWorkout/:userId', requireUserId, (req, res) => {
  const userId = req.userId;
  const {dateTime, logId} = req.body;

  console.log(userId)
  
  const sql = `
    DELETE FROM individual_workouts WHERE UserID = ? AND DateTime = ? AND LogID = ?;
  `;
  db.run(sql, [userId, dateTime, logId], function(err) {
    if (err) {
      console.log(err)
    }
    console.log('Rows deleted:', this.changes); 
    res.json({ success: true, insertedId: this.lastID });
  });
});

// Submit individual workout logs
app.post('/individual_workouts/:userId', requireUserId, (req, res) => {
  const userId = req.userId;
  const {
    WorkoutName, WeightSet1, RepsSet1, WeightSet2, RepsSet2, WeightSet3, RepsSet3,
  } = req.body;

  const dateTime = new Date().toISOString();

  if (!WorkoutName) return res.status(400).json({ success: false, message: 'WorkoutName required' });

  const sql = `
    INSERT INTO individual_workouts 
    (UserID, WorkoutName, WeightSet1, RepsSet1, WeightSet2, RepsSet2, WeightSet3, RepsSet3, DateTime) 
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;
  db.run(sql, [userId, WorkoutName, WeightSet1, RepsSet1, WeightSet2, RepsSet2, WeightSet3, RepsSet3, dateTime], function(err) {
    if (err) return res.status(500).json({ success: false, message: err.message });
    res.json({ success: true, insertedId: this.lastID });
  });
});

//#endregion

//#region get apis

// Get today's scheduled workouts for user
app.get('/workouts_by_day/:userId', requireUserId, (req, res) => {
  const userId = req.userId;

  // Get EST time (America/New_York)
  const estDate = DateTime.now().setZone('America/New_York');
  const dayOfWeek = estDate.weekday % 7; // Luxon: Monday=1 ... Sunday=7, JS: Sunday=0

  // Rotate Luxon's weekdays to JS's mapping
  // Sunday=0, Monday=1, Tuesday=2, ... Saturday=6
  const dayMap = [
    'SundayMuscleGroup',    // 0
    'MondayMuscleGroup',    // 1
    'TuesdayMuscleGroup',   // 2
    'WednesdayMuscleGroup', // 3
    'ThursdayMuscleGroup',  // 4
    'FridayMuscleGroup',    // 5
    'SaturdayMuscleGroup',  // 6
  ];
  const todayCol = dayMap[dayOfWeek];

  console.log(`User ${userId} - Day of week: ${dayOfWeek} (${todayCol})`);

  db.get(`SELECT ${todayCol} AS muscleGroup FROM workout_schedule WHERE UserID = ?`, [userId], (err, row) => {
    if (err) {
      console.error('Error querying schedule:', err);
      return res.status(500).json({ error: err.message });
    }
    if (!row) {
      console.log('No schedule row found for user');
      return res.json([]);
    }
    console.log(`Muscle group for today: ${row.muscleGroup}`);

    if (!row.muscleGroup) {
      console.log('Muscle group is null or empty for today');
      return res.json([]);
    }

    const sql = `
      SELECT w.WorkoutName FROM workouts w 
      WHERE LOWER(w.MuscleGroup) = LOWER(?)
      AND w.MuscleGroup IS NOT NULL
    `;
    db.all(sql, [row.muscleGroup], (err2, rows) => {
      if (err2) {
        console.error('Error querying workouts:', err2);
        return res.status(500).json({ error: err2.message });
      }
      console.log(`Returning workouts: ${rows.map(r => r.WorkoutName).join(', ')}`);
      res.json(rows);
    });
  });
});

app.get('/workoutCalendar/:year/:month/:userIds', (req, res) => {
  const { year, month, userIds } = req.params;
  if (!year || !month || !userIds) return res.status(400).json({ error: 'Missing params' });

  const users = userIds.split(',').map(id => Number(id)).filter(id => !isNaN(id));
  if (users.length === 0) return res.status(400).json({ error: 'No valid userIds' });

  // dates for start/end of month in ISO (UTC)
  const startDate = DateTime.fromObject({ year: Number(year), month: Number(month), day: 1 }).startOf('day').toISO();
  const endDate = DateTime.fromObject({ year: Number(year), month: Number(month) })
    .endOf('month')
    .endOf('day')
    .toISO();

  const placeholders = users.map(() => '?').join(',');

  // Query distinct UserID and date of workouts in this month
  const sql = `
    SELECT DISTINCT UserID, DATE(DateTime) as workoutDate
    FROM individual_workouts
    WHERE UserID IN (${placeholders})
      AND DateTime IS NOT NULL
      AND DATE(DateTime) BETWEEN ? AND ?
  `;

  db.all(sql, [...users, startDate, endDate], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });

    // Count users per day
    const dayToUserSet = {};
    rows.forEach(row => {
      if (!dayToUserSet[row.workoutDate]) dayToUserSet[row.workoutDate] = new Set();
      dayToUserSet[row.workoutDate].add(row.UserID);
    });

    // Compose response object: date -> number of users logged
    const result = {};
    for (const date in dayToUserSet) {
      result[date] = dayToUserSet[date].size;
    }

    res.json(result);
  });
});


app.get('/getWorkoutHistory/:userId', requireUserId, (req, res) => {
  const userId = req.userId;
  const estDate = DateTime.now().setZone('America/New_York').startOf('day'); // Today EST

  // Fetch user workout schedule (days of week they work out)
  db.get(`SELECT MondayMuscleGroup, TuesdayMuscleGroup, WednesdayMuscleGroup, ThursdayMuscleGroup, FridayMuscleGroup, SaturdayMuscleGroup, SundayMuscleGroup FROM workout_schedule WHERE UserID = ?`, [userId], (err, scheduleRow) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!scheduleRow) return res.status(404).json({ error: 'Workout schedule not found for user' });

    // Identify workout days of the week (0=Sunday ... 6=Saturday) for which muscle group is not null or empty
    const workoutDays = [];
    const dayMap = ['SundayMuscleGroup','MondayMuscleGroup','TuesdayMuscleGroup','WednesdayMuscleGroup','ThursdayMuscleGroup','FridayMuscleGroup','SaturdayMuscleGroup'];
    for (let i=0; i<7; i++) {
      const key = dayMap[i];
      if (scheduleRow[key] && scheduleRow[key].trim() !== '') workoutDays.push(i);
    }
    if (workoutDays.length === 0) {
      return res.json({ consecutiveDays: 0 });
    }

    // Fetch all workout logs for user with non-null DateTime, sorted descending by DateTime
    db.all(`SELECT DateTime FROM individual_workouts WHERE UserID = ? AND DateTime IS NOT NULL ORDER BY DateTime DESC`, [userId], (err2, logs) => {
      if (err2) return res.status(500).json({ error: err2.message });
      if (!logs.length) return res.json({ consecutiveDays: 0 });

      // Parse workout log dates as Luxon DateTimes in EST, only keep date part
      const workoutDatesSet = new Set(logs.map(log => DateTime.fromISO(log.DateTime, {zone: 'America/New_York'}).toISODate()));

      // Function to get previous scheduled workout day (cycling backwards)
      function getPrevWorkoutDay(day) {
        let prevDay = (day - 1 + 7) % 7;
        while (!workoutDays.includes(prevDay)) {
          prevDay = (prevDay - 1 + 7) % 7;
        }
        return prevDay;
      }

      // Function to get next scheduled workout day (cycling forwards)
      function getNextWorkoutDay(day) {
        let nextDay = (day + 1) % 7;
        while (!workoutDays.includes(nextDay)) {
          nextDay = (nextDay + 1) % 7;
        }
        return nextDay;
      }

      // Start checking consecutive days from today backward
      let consecutiveCount = 0;
      let checkDate = estDate;
      let currentDay = estDate.weekday % 7; // Luxon: Monday=1..Sunday=7, mod 7 gives Sunday=0...Saturday=6 for easier mapping

      // Adjust currentDay from Luxon for Sunday=0 ... Saturday=6
      currentDay = currentDay === 0 ? 7 : currentDay; // Fix to fit Sunday=7 temporarily, will map

      // Due to mod 7, Sunday=0, Monday=1,... Saturday=6, use currentDay directly with mod 7
      currentDay = estDate.weekday % 7;

      // Loop to check consecutive scheduled workout days going backward from today
      while (true) {
        // If today is a workout day, check if workout logged on this date
        if (workoutDays.includes(currentDay)) {
          if (workoutDatesSet.has(checkDate.toISODate())) {
            consecutiveCount++;
          } else {
            // Missed workout on scheduled day → stop counting
            break;
          }
        }
        // Move to previous scheduled workout day and date
        currentDay = getPrevWorkoutDay(currentDay);
        // Calculate days difference between this and previous scheduled workout day
        let daysDiff = (7 + (currentDay - ((checkDate.weekday) % 7))) % 7;
        if (daysDiff === 0) daysDiff = 7;
        checkDate = checkDate.minus({ days: daysDiff });
      }

      // Update user's ConsecutiveWorkoutDays in the users table
      db.run(`UPDATE users SET ConsecutiveWorkoutDays = ? WHERE UserID = ?`, [consecutiveCount, userId], (err3) => {
        if (err3) {
          console.error('Error updating consecutive days:', err3.message);
        }
        // Return the count
        return res.json({ consecutiveDays: consecutiveCount });
      });
    });
  });
});

// Get latest individual workouts per type for user

app.get('/individual_workouts/:userId', requireUserId, (req, res) => {
  const userId = req.userId;
  const date = req.query.date; // optional date string YYYY-MM-DD

  if (date) {
    // Query workouts for the specific date
    const startOfDay = `${date}T00:00:00`;
    const endOfDay = `${date}T23:59:59`;

    const sql = `
      SELECT * FROM individual_workouts
      WHERE UserID = ?
        AND DateTime BETWEEN ? AND ?
      ORDER BY LogID DESC
    `;
    db.all(sql, [userId, startOfDay, endOfDay], (err, rows) => {
      if (err) return res.status(500).json({ error: err.message });
      return res.json(rows);
    });
  } else {
    // Original logic with latest logs per workout name and muscle group check
    // Get day of week in EST for schedule
    const estDate = DateTime.now().setZone('America/New_York');
    const luxonWeekday = estDate.weekday; // Monday=1 ... Sunday=7
    const dayOfWeek = luxonWeekday % 7;

    const dayMap = [
      'SundayMuscleGroup',
      'MondayMuscleGroup',
      'TuesdayMuscleGroup',
      'WednesdayMuscleGroup',
      'ThursdayMuscleGroup',
      'FridayMuscleGroup',
      'SaturdayMuscleGroup',
    ];
    const todayCol = dayMap[dayOfWeek];

    db.get(`SELECT ${todayCol} AS muscleGroup FROM workout_schedule WHERE UserID = ?`, [userId], (err, scheduleRow) => {
      if (err) return res.status(500).json({ error: err.message });
      if (!scheduleRow?.muscleGroup) return res.json([]);

      const muscleGroup = scheduleRow.muscleGroup;
      const sql = `
        SELECT iw.* FROM individual_workouts iw
        INNER JOIN (
          SELECT WorkoutName, MAX(LogID) AS MaxLogID FROM individual_workouts WHERE UserID = ? GROUP BY WorkoutName
        ) latest ON iw.WorkoutName = latest.WorkoutName AND iw.LogID = latest.MaxLogID
        WHERE iw.UserID = ? AND iw.WorkoutName IN (
          SELECT WorkoutName FROM workouts WHERE MuscleGroup = ?
        )
        ORDER BY iw.LogID DESC
      `;
      db.all(sql, [userId, userId, muscleGroup], (err2, rows) => {
        if (err2) return res.status(500).json({ error: err2.message });
        res.json(rows);
      });
    });
  }
});

//#endregion

//#region Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server listening on port ${PORT}`));
//#endregion