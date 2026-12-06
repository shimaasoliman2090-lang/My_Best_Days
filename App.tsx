import { useEffect, useState } from 'react';
import {
  CalendarDays,
  CheckSquare,
  Home,
  NotebookPen,
  Settings,
  WifiOff,
} from 'lucide-react';
import {
  addDaysToDateKey,
  getCurrentJourneyDay,
  HabitId,
} from './data/journeyData';
import {
  createDefaultNotificationSettings,
  createDefaultProfile,
  DayLog,
  importBackupPayload,
  JournalEntry,
  JourneyProfile,
  loadAllJourneyData,
  NotificationSettings,
  resetJourneyData,
  saveDayLog,
  saveJournalEntry,
  saveNotificationSettings,
  saveProfile,
} from './db/storage';
import { CalendarProgressView } from './components/CalendarProgressView';
import { DailyHabitsView } from './components/DailyHabitsView';
import { DashboardView } from './components/DashboardView';
import { JournalView } from './components/JournalView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SettingsView } from './components/SettingsView';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { reconcilePushState } from './utils/pushClient';

type TabKey = 'dashboard' | 'today' | 'calendar' | 'journal' | 'settings';

const NAV_ITEMS: { key: TabKey; label: string; icon: typeof Home }[] = [
  { key: 'dashboard', label: 'الرئيسية', icon: Home },
  { key: 'today', label: 'مهام اليوم', icon: CheckSquare },
  { key: 'calendar', label: 'التقويم', icon: CalendarDays },
  { key: 'journal', label: 'مساحتي', icon: NotebookPen },
  { key: 'settings', label: 'الإعدادات', icon: Settings },
];

function getInitialTab(): TabKey {
  if (typeof window === 'undefined') return 'dashboard';
  const param = new URLSearchParams(window.location.search).get('tab');
  if (
    param === 'dashboard' ||
    param === 'today' ||
    param === 'calendar' ||
    param === 'journal' ||
    param === 'settings'
  ) {
    return param;
  }
  return 'dashboard';
}

export default function App() {
  const isOnline = useOnlineStatus();
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>(getInitialTab);

  const [profile, setProfile] = useState<JourneyProfile>(createDefaultProfile);
  const [dayLogs, setDayLogs] = useState<Record<number, DayLog>>({});
  const [journalEntries, setJournalEntries] = useState<
    Record<number, JournalEntry>
  >({});
  const [notificationSettings, setNotificationSettings] =
    useState<NotificationSettings>(createDefaultNotificationSettings);

  const currentDay = getCurrentJourneyDay(profile.startDate);
  const [selectedHabitDay, setSelectedHabitDay] = useState<number>(1);
  const [selectedJournalDay, setSelectedJournalDay] = useState<number>(1);

  useEffect(() => {
    let active = true;
    void loadAllJourneyData()
      .then(async (data) => {
        if (!active) return;
        setProfile(data.profile);
        setDayLogs(data.dayLogs);
        setJournalEntries(data.journalEntries);
        setNotificationSettings(data.notificationSettings);
        const day = getCurrentJourneyDay(data.profile.startDate);
        setSelectedHabitDay(day);
        setSelectedJournalDay(day);

        const reconciled = await reconcilePushState(data.notificationSettings);
        if (active && reconciled.active !== data.notificationSettings.pushEnabled) {
          const syncedSettings: NotificationSettings = {
            ...data.notificationSettings,
            pushEnabled: reconciled.active,
            updatedAt: new Date().toISOString(),
          };
          setNotificationSettings(syncedSettings);
          await saveNotificationSettings(syncedSettings);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const navigateToTab = (tab: TabKey) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleHabit = async (dayNumber: number, habitId: HabitId) => {
    const existing = dayLogs[dayNumber];
    const currentHabits = existing?.completedHabits ?? [];
    const exists = currentHabits.includes(habitId);
    const nextHabits = exists
      ? currentHabits.filter((id) => id !== habitId)
      : [...currentHabits, habitId];

    const updatedLog: DayLog = {
      dayNumber,
      dateKey: addDaysToDateKey(profile.startDate, dayNumber - 1),
      completedHabits: nextHabits,
      updatedAt: new Date().toISOString(),
    };

    setDayLogs((prev) => ({
      ...prev,
      [dayNumber]: updatedLog,
    }));
    await saveDayLog(updatedLog);
  };

  const handleSaveJournal = async (entry: JournalEntry) => {
    setJournalEntries((prev) => ({
      ...prev,
      [entry.dayNumber]: entry,
    }));
    await saveJournalEntry(entry);
  };

  const handleUpdateProfile = async (nextProfile: JourneyProfile) => {
    setProfile(nextProfile);
    await saveProfile(nextProfile);
    const nextCurrentDay = getCurrentJourneyDay(nextProfile.startDate);
    setSelectedHabitDay(nextCurrentDay);
    setSelectedJournalDay(nextCurrentDay);
  };

  const handleUpdateNotifications = async (
    nextSettings: NotificationSettings
  ) => {
    setNotificationSettings(nextSettings);
    await saveNotificationSettings(nextSettings);
  };

  const handleImportBackup = async (rawJson: string) => {
    const restored = await importBackupPayload(rawJson);
    setProfile(restored.profile);
    setDayLogs(restored.dayLogs);
    setJournalEntries(restored.journalEntries);
    const reconciled = await reconcilePushState(restored.notificationSettings);
    const syncedSettings: NotificationSettings = {
      ...restored.notificationSettings,
      pushEnabled: reconciled.active,
      updatedAt: new Date().toISOString(),
    };
    setNotificationSettings(syncedSettings);
    await saveNotificationSettings(syncedSettings);
    const day = getCurrentJourneyDay(restored.profile.startDate);
    setSelectedHabitDay(day);
    setSelectedJournalDay(day);
  };

  const handleResetJourney = async () => {
    const fresh = await resetJourneyData();
    setProfile(fresh.profile);
    setDayLogs(fresh.dayLogs);
    setJournalEntries(fresh.journalEntries);
    setSelectedHabitDay(1);
    setSelectedJournalDay(1);
    navigateToTab('dashboard');
  };

  if (loading) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-[#FAF6F0] p-6 text-center">
        <img
          src="/icon.svg"
          alt="شعار أنا.. نسخة أجمل"
          className="h-16 w-16 rounded-2xl border border-[#E6DAC8]"
        />
        <p className="font-editorial mt-4 text-xl font-bold text-[#2D2926]">
          أنا.. نسخة أجمل
        </p>
        <p className="mt-1 text-xs text-[#6E655D]">جاري تهيئة مساحتكِ...</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-[#FAF6F0] text-[#2D2926]">
      {/* Top Bar (3-zone contract on desktop, compact 48px bar on mobile) */}
      <header className="sticky top-0 z-30 border-b border-[#E6DAC8] bg-[#FAF6F0]/92 backdrop-blur-md">
        <div className="mx-auto flex h-12 max-w-6xl items-center justify-between gap-4 px-4 sm:h-16 sm:px-6 lg:gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigateToTab('dashboard')}
            className="flex items-center gap-2.5 text-right whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#557157]"
          >
            <img
              src="/icon.svg"
              alt=""
              className="h-8 w-8 rounded-lg border border-[#E6DAC8]"
            />
            <span className="font-editorial text-lg font-bold text-[#2D2926] sm:text-xl">
              أنا.. نسخة أجمل
            </span>
          </button>

          {/* Zone 2: Desktop Navigation Links */}
          <nav
            className="hidden items-center gap-6 md:flex"
            aria-label="التنقل الرئيسي"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => navigateToTab(item.key)}
                  className={`border-b-2 py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'border-[#557157] text-[#2D2926]'
                      : 'border-transparent text-[#6E655D] hover:text-[#2D2926]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            <PWAInstallButton
              variant="header"
              onOpenInstallGuide={() => navigateToTab('settings')}
            />
          </div>
        </div>
      </header>

      {/* Offline Notification Strip (only rendered when offline) */}
      {!isOnline && (
        <div className="border-b border-[#E2D6C3] bg-[#F3ECE1] px-4 py-2 text-center text-xs text-[#5C4B33]">
          <span className="inline-flex items-center gap-1.5">
            <WifiOff className="h-3.5 w-3.5" />
            <span>
              أنتِ الآن دون اتصال بالإنترنت — جميع عاداتكِ ومذكراتكِ تعمل وتُحفظ محلياً بأمان.
            </span>
          </span>
        </div>
      )}

      {/* Main Content Area */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-24 sm:px-6 md:pb-12">
        {activeTab === 'dashboard' && (
          <DashboardView
            userName={profile.userName}
            currentDay={currentDay}
            startDate={profile.startDate}
            dayLogs={dayLogs}
            pushEnabled={notificationSettings.pushEnabled}
            onGoToToday={() => {
              setSelectedHabitDay(currentDay);
              navigateToTab('today');
            }}
            onSelectDay={(day) => {
              setSelectedHabitDay(day);
              navigateToTab('today');
            }}
            onOpenNotifications={() => navigateToTab('settings')}
          />
        )}

        {activeTab === 'today' && (
          <DailyHabitsView
            selectedDay={selectedHabitDay}
            currentDay={currentDay}
            startDate={profile.startDate}
            dayLogs={dayLogs}
            onChangeDay={setSelectedHabitDay}
            onToggleHabit={(day, id) => void handleToggleHabit(day, id)}
            onOpenJournalForDay={(day) => {
              setSelectedJournalDay(day);
              navigateToTab('journal');
            }}
          />
        )}

        {activeTab === 'calendar' && (
          <CalendarProgressView
            currentDay={currentDay}
            startDate={profile.startDate}
            dayLogs={dayLogs}
            journalEntries={journalEntries}
            onToggleHabit={(day, id) => void handleToggleHabit(day, id)}
            onOpenJournalForDay={(day) => {
              setSelectedJournalDay(day);
              navigateToTab('journal');
            }}
            onOpenHabitsForDay={(day) => {
              setSelectedHabitDay(day);
              navigateToTab('today');
            }}
          />
        )}

        {activeTab === 'journal' && (
          <JournalView
            selectedDay={selectedJournalDay}
            currentDay={currentDay}
            startDate={profile.startDate}
            journalEntries={journalEntries}
            onChangeDay={setSelectedJournalDay}
            onSaveJournal={handleSaveJournal}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            profile={profile}
            notificationSettings={notificationSettings}
            onUpdateProfile={handleUpdateProfile}
            onUpdateNotifications={handleUpdateNotifications}
            onImportBackup={handleImportBackup}
            onResetJourney={handleResetJourney}
          />
        )}
      </main>

      {/* Desktop Quiet Footer */}
      <footer className="hidden border-t border-[#E6DAC8] bg-[#FAF6F0] py-6 text-center text-xs text-[#6E655D] md:block">
        أنا.. نسخة أجمل · MY BEST 60 · رحلة الستين يوماً للتوازن والجمال الداخلي والخارجي
      </footer>

      {/* Mobile Bottom Tab Bar (60px + safe area) */}
      <nav
        className="fixed right-0 bottom-0 left-0 z-40 border-t border-[#E6DAC8] bg-[#FDFBF7]/95 backdrop-blur-md pb-safe md:hidden"
        aria-label="التنقل السفلي"
      >
        <div className="grid h-[60px] grid-cols-5 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => navigateToTab(item.key)}
                className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 transition-colors ${
                  isActive ? 'text-[#557157]' : 'text-[#7A7067]'
                }`}
              >
                <Icon
                  className="h-5 w-5"
                  strokeWidth={isActive ? 2.25 : 1.75}
                />
                <span className="text-[11px] font-medium whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
