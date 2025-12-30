# Plan: Multi-Timer Support with Even Time Distribution

**Date:** 2025-12-27
**Feature:** Allow multiple concurrent timers with automatic even time distribution
**Constraint:** Maximum 3 concurrent timers allowed

---

## Current System Analysis

### Existing Infrastructure
- `activeTimers` object already supports multiple timers (app.js:1122)
- Each timer has: `startTime`, `taskId`, `taskTitle`, `billable`, `timeEntryId`, `initialHours`, `lastSaveTime`
- Auto-save runs every 60 seconds for all active timers (app.js:1440)
- Timer UI already exists in task cards

### Current Limitation
- Lines 1154-1161: Explicitly stops other timers when starting a new one
- Simple elapsed time calculation: `elapsed = now - startTime`

---

## Architecture Design

### Time Segmentation Model

When timers start/stop at different times, we need to track **time segments** with different split ratios:

**Example Scenario:**
```
9:00 AM - Timer A starts (1 active)  → 100% to A
9:30 AM - Timer B starts (2 active)  → 50% to A, 50% to B
10:00 AM - Timer C starts (3 active) → 33% to A, 33% to B, 33% to C
10:30 AM - Timer A stops (2 active)  → 50% to B, 50% to C
```

**Timer A's total time:**
- Segment 1: 9:00-9:30 (30 min × 100%) = 30 min
- Segment 2: 9:30-10:00 (30 min × 50%) = 15 min
- Segment 3: 10:00-10:30 (30 min × 33%) = 10 min
- **Total: 55 minutes**

### New Data Structure

```javascript
activeTimers = {
    taskId: {
        taskId: number,
        taskTitle: string,
        billable: boolean,
        timeEntryId: number,
        initialHours: number,
        segments: [
            {
                segmentStart: timestamp,
                activeTimerCount: number,
                timerIds: [taskId1, taskId2, ...]
            }
        ],
        lastSaveTime: timestamp
    }
}

// Global segment history for calculating splits
timerHistory = [
    {
        timestamp: number,
        activeTimerIds: [taskId1, taskId2, ...],
        event: 'start' | 'stop',
        affectedTaskId: taskId
    }
]
```

---

## Implementation Plan

### **Phase 1: Core Time Calculation Logic**

#### 1.1: Create Time Distribution Calculator
- New function: `calculateDistributedTime(taskId, fromTime, toTime)`
- Iterate through timer history segments
- For each segment, calculate: `segmentDuration / activeCount`
- Sum all segments for the task
- Return total hours for that timer

#### 1.2: Update Auto-Save Logic
- Modify `autoSaveTimers()` (line 1440)
- Replace simple elapsed calculation with `calculateDistributedTime()`
- Update each timer's time entry with its proportional share

#### 1.3: Update Stop Timer Logic
- Modify `stopTimer()` (line 1284)
- Use `calculateDistributedTime()` instead of simple elapsed
- Record stop event in timer history

---

### **Phase 2: Remove Single-Timer Restriction**

#### 2.1: Remove Auto-Stop Logic
- Remove lines 1154-1161 in `startTimer()` function
- Allow multiple timers to run concurrently

#### 2.2: Update Timer History Tracking
- When timer starts: add START event to history
- When timer stops: add STOP event to history
- Track which timers were active at each point

#### 2.3: Update Segment Creation
- When any timer starts/stops, create new segment for all active timers
- Each segment knows: start time, active timer count, which timers are active

---

### **Phase 3: UI Updates**

#### 3.1: Activity Note Card
- Currently shows single active task (line 1487)
- Update to show list of all active timers
- Display format: "Working on X tasks: TaskA, TaskB, TaskC"
- Show total split: "Time split X ways"

#### 3.2: Timer Display Updates
- Keep existing timer display per task card
- Add split indicator: "Running (split X ways)"
- Update timer display every second to show current time WITH split applied

#### 3.3: Visual Indicators
- Add badge showing split ratio: "33%" on each active timer
- Highlight all active timer cards with special border/background
- Create dashboard showing all running timers at once

#### 3.4: Timer Limit Modal (NEW)
- Create modal that appears when user tries to start 4th timer
- Modal elements:
  - **Title:** "Slow Down! 🛑"
  - **Message:** "You can only work on 3 things at a time."
  - **Instruction:** "Which timer(s) would you like to stop before starting **[New Task Name]**?"
  - **List of active timers:**
    - Show each running timer with checkbox
    - Display: Task title, current elapsed time, split ratio
    - Allow selecting multiple timers to stop
  - **Buttons:**
    - "Stop Selected & Start New Timer" (enabled only when ≥1 timer selected)
    - "Cancel" (abort starting new timer)
- User experience:
  - Must choose at least 1 timer to stop
  - Can stop multiple timers (e.g., stop 2, leaving only 1 running)
  - After stopping, new timer starts automatically
  - Modal closes and new timer begins

---

### **Phase 4: Persistence & Recovery**

#### 4.1: Enhanced LocalStorage
- Save timer history in addition to active timers
- Store: `localStorage.setItem('timerHistory', JSON.stringify(timerHistory))`
- On page load, restore both active timers AND history

#### 4.2: Crash Recovery
- Load active timers from localStorage
- Reconstruct time segments from history
- Calculate accurate time for each timer
- Resume auto-save for all active timers

---

### **Phase 5: Edge Cases & Validation**

#### 5.1: Handle Simultaneous Operations
- What if user starts/stops multiple timers rapidly?
- Debounce segment creation (max 1 segment creation per second)
- Queue segment events and process in order

#### 5.2: Clock Adjustments
- Handle system time changes (daylight saving, manual adjustment)
- Use `performance.now()` for relative time within session
- Use `Date.now()` only for persistence

#### 5.3: Maximum Active Timers (HARD LIMIT: 3)
- **Enforce maximum of 3 concurrent timers**
- When user tries to start 4th timer:
  - Show modal: "Slow down! You can only work on 3 things at a time."
  - Display list of currently running timers with checkboxes
  - Message: "Which timer(s) would you like to stop before starting [New Task Name]?"
  - User must stop at least 1 timer to proceed
  - Provide "Cancel" option to abort starting new timer
- Implementation:
  ```javascript
  if (Object.keys(activeTimers).length >= 3) {
      showTimerLimitModal(taskId, taskTitle);
      return;
  }
  ```
- Benefits:
  - Prevents cognitive overload
  - Keeps performance manageable (max 3 API calls per minute)
  - Simpler time distribution calculations (max 33% split)

#### 5.4: Data Integrity
- Validate timer history doesn't have gaps
- Ensure active timer count matches reality
- Log warnings for inconsistencies

---

## Implementation Approach Options

### **Option A: Segment-Based (Recommended)**
✅ Accurate time distribution
✅ Handles all edge cases correctly
✅ Audit trail of timer activity
❌ More complex implementation
❌ Larger localStorage footprint

### **Option B: Simple Proportional Split**
- Track only current active timers
- When saving, divide elapsed time evenly
- No historical tracking
✅ Simpler to implement
❌ Less accurate (can't handle dynamic changes correctly)
❌ Example issue: If 3 timers run for 30 min, then 1 stops and 2 run for 30 min more, the simple split would give wrong totals

**Recommendation: Option A** for accuracy and auditability

---

## Detailed File Changes

### Files to Modify

#### 1. `static/js/app.js` (main changes)
- Lines 1122-1125: Add `timerHistory` global variable and `MAX_CONCURRENT_TIMERS = 3` constant
- Lines 1153-1161: Replace auto-stop logic with 3-timer limit check
- Lines 1284-1383: Update `stopTimer()` with distribution logic
- Lines 1440-1484: Update `autoSaveTimers()` with distribution logic
- Add new functions:
  - `calculateDistributedTime(taskId, fromTime, toTime)` - Calculate time with distribution
  - `addTimerHistoryEvent(event, taskId)` - Track timer start/stop events
  - `getActiveTimerCount(atTime)` - Get number of active timers at specific time
  - `getCurrentSplitRatio()` - Get current split percentage
  - `showTimerLimitModal(taskId, taskTitle)` - Show "slow down" modal
  - `stopSelectedTimersAndStart(taskId, taskTitle, billable, selectedTimerIds)` - Stop selected timers and start new one

#### 2. `templates/index.html` (UI updates)
- Update activity note card to show multiple tasks
- Add split ratio badge to timer displays
- Add new modal: "Timer Limit Modal"
  - Modal ID: `timerLimitModal`
  - Contains: title, message, list of active timers with checkboxes, buttons
  - Similar structure to existing modals in the file

### No Backend Changes Required
- Existing API endpoints handle multiple time entries fine
- Database schema supports this (multiple time entries per task per day)

---

## Testing Strategy

### Test Cases
1. **Single timer:** Verify works same as before (100% time allocation)
2. **Two simultaneous timers:** Both should get 50% of elapsed time
3. **Staggered start:** Timer A runs 30 min alone, then Timer B starts and both run 30 min → A gets 45 min total, B gets 15 min
4. **Three timers:** Start A, start B, start C → each gets 33.33%
5. **Dynamic changes:** A+B running, C starts, A stops → verify correct splits
6. **Page reload:** Active timers restore correctly with accurate time
7. **Auto-save:** All timers save proportional time every minute
8. **Long running:** Timers run for hours, verify accuracy
9. **Timer limit enforcement:** Try to start 4th timer → modal appears with "Slow down!" message
10. **Timer selection in modal:** Select 1 timer to stop → new timer starts, selected timer stops
11. **Cancel timer limit modal:** Click Cancel → modal closes, no timers change
12. **Stop multiple timers:** Select 2 timers to stop in modal → both stop, new timer starts (now only 2 running)

### Validation
- Sum of all active timer hours should equal real elapsed time
- Example: 3 timers run for 60 min → sum should be 60 min total (20+20+20)

---

## Migration Considerations

### Backward Compatibility
- Existing timer data in localStorage may not have `segments` array
- Add migration logic in `loadActiveTimers()`:
  ```javascript
  if (!timerData.segments) {
      // Legacy timer - convert to new format
      timerData.segments = [{
          segmentStart: timerData.startTime,
          activeTimerCount: 1,
          timerIds: [taskId]
      }];
  }
  ```

### User Communication
- Add help tooltip explaining multi-timer feature
- Show split ratio prominently so users understand time division
- Consider adding setting to disable (fallback to single timer mode)

---

## Performance Considerations

### Auto-Save Load
- Current: 1 API call per minute (single timer)
- New: N API calls per minute (N active timers)
- Maximum: 3 timers = 3 calls/min = very light load
- No need for batching with only 3 timers

### LocalStorage Size
- Timer history grows over time
- Implement cleanup: Keep only last 24 hours of history
- Or keep only history since last auto-save (can discard old segments)

### UI Updates
- Timer display updates every second for ALL active timers
- Maximum 3 timers = 3 DOM updates/second = very light load
- Simple `setInterval` is sufficient (no need for `requestAnimationFrame`)

---

## Future Enhancements

### Optional Features
1. **Custom split ratios:** Instead of even split, let user assign percentages
2. **Timer groups:** Group related timers together (e.g., all GMS timers)
3. **Time limits:** Warning when timer exceeds expected duration
4. **Analytics:** Show pie chart of time distribution across tasks
5. **Quick timer switching:** One-click to stop all and start specific timer

---

## Implementation Timeline Estimate

### Phase 1: Core Logic (4-6 hours)
- Time distribution calculator
- Update auto-save and stop logic
- Testing with various scenarios

### Phase 2: Remove Restrictions (2-3 hours)
- Remove single-timer enforcement
- Implement timer history tracking
- Segment management

### Phase 3: UI Updates (3-4 hours)
- Multi-timer activity card
- Split ratio indicators
- Visual enhancements

### Phase 4: Persistence (2-3 hours)
- Enhanced localStorage
- Crash recovery
- Migration logic

### Phase 5: Polish & Testing (3-4 hours)
- Edge case handling
- Comprehensive testing
- Documentation

**Total Estimated Time: 14-20 hours**

---

## Success Criteria

✅ Multiple timers can run concurrently (up to 3 maximum)
✅ Time is distributed evenly among active timers
✅ Dynamic timer changes handled correctly
✅ Auto-save works for all active timers
✅ Page reload/crash recovery preserves timer state
✅ UI clearly shows which timers are active and split ratio
✅ Total time across all timers equals actual elapsed time
✅ 3-timer limit enforced with helpful modal
✅ "Slow down!" modal appears when trying to start 4th timer
✅ User can select which timer(s) to stop before starting new one
✅ No performance degradation with up to 3 concurrent timers
✅ Backward compatible with existing timer data

---

## Risk Mitigation

### High Risk Areas
1. **Time calculation accuracy** - Extensive testing required
2. **localStorage corruption** - Implement validation and recovery
3. **Performance with many timers** - Load testing needed
4. **User confusion** - Clear UI and documentation critical

### Mitigation Strategies
- Implement comprehensive logging for debugging
- Add validation checks at every step
- Create rollback mechanism to single-timer mode
- Provide clear user documentation with examples

---

This plan provides accurate, auditable time tracking for multiple concurrent tasks while maintaining data integrity and user experience.
