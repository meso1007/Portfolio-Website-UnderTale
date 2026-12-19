

import React, { useState, useEffect, useRef } from 'react';
import { Swords } from 'lucide-react';
import { ViewState, GameRoute } from './types';
import { PLAYER_NAME, PLAYER_LV, PLAYER_ROLE, PLAYER_LOCATION, PLAYER_TRAITS, INTRO_TITLE, INTRO_SUBTITLE, INTRO_START_TEXT } from './constants';
import { BattleButton } from './components/BattleButton';
import { FightView } from './views/FightView';
import { ActView } from './views/ActView';
import { ItemView } from './views/ItemView';
import { MercyView } from './views/MercyView';
import { SecretView } from './views/SecretView';
import { Ending } from './components/Ending';
import pixelUser from './assets/pixel-user.webp';
import { Typewriter } from './components/Typewriter';
import { playEncounterSequence, playMenuMove, ensureContext, playDamage, playSave, playGlitch, playConfirm, playSelect, playHeartbeat, isSfxMuted, toggleSfxMuted } from './utils/sound';
import { SavePoint } from './components/SavePoint';
import { BgmTrack, isBgmMuted, startBgm, setBgmTrack, toggleBgmMuted } from './utils/bgm';
import { isTyping, skipTyping } from './utils/typing';
import { unlockAchievement } from './utils/achievements';

const MAX_HP = 101;
const DAMAGE_PER_HIT = 25;

const VIEW_ORDER = [ViewState.FIGHT, ViewState.ACT, ViewState.ITEM, ViewState.MERCY];

const AVATAR_LINES_SUBTLE = [
  "Still here? Good. Look around.",
  "I built this whole thing, you know.",
  "Coffee is a valid tech stack.",
  "My favorite project? Probably Tagoly.",
  "Some doors only open in a certain order.",
  "Have you tried the star at the bottom?",
];

const AVATAR_LINES_MEDIUM = [
  "This site has three routes. You found one.",
  "The secret is closer than you think.",
  "If you're hiring, my inbox is open.",
  "The star at the bottom right is not decoration.",
  "Try pressing the menu in a different order.",
  "Press the star. I read every message.",
];

const AVATAR_LINES_STRONG = [
  "SKILLS → HISTORY → CONTACT → PROJECTS. That is the order.",
  "Attack me five times if you want the other ending.",
  "The star saves your message. Go on.",
  "You already know the order. Use it.",
  "There is a room that does not exist. You are close.",
  "Still here? Good. Look around.",
];

const FIRST_MEETING_LINES = [
  "Oh — a visitor. Nice to meet you.",
  "First time here? Welcome to my little timeline.",
  "I don't think we've met. I'm Shoya.",
  "You're new. I can tell.",
  "By the way, the star at the bottom saves your message."
];

const AVATAR_HINTS = [
  "There is a hidden order in the menu.",
  "Try SKILLS → HISTORY → CONTACT → PROJECTS.",
  "Attack me five times. I dare you.",
  "This portfolio has a secret track.",
  "The path you are looking for is already written."
];

const CRITICAL_LINE = "Please... don't. I'll write the tests. I'll fix the bugs. I'll do anything.";

const ordinal = (value: number): string => {
  const mod100 = value % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${value}th`;
  switch (value % 10) {
    case 1: return `${value}st`;
    case 2: return `${value}nd`;
    case 3: return `${value}rd`;
    default: return `${value}th`;
  }
};

const RESET_LINES = [
  "Why... why did you defeat me?",
  "Again? Do you have nothing better to do?",
  "How many times are you going to defeat me?",
  "I've lost count. Have you?"
];

const RESET_COUNT_KEY = 'undertale_reset_count';

const WEB_DEV_PAINS = [
  "MERGE CONFLICT!",
  "PROD DB DELETED!",
  "NULL POINTER!",
  "404 NOT FOUND!",
  "LEGACY CODE!",
  "CSS OVERFLOW!",
  "GIT PUSH -F REJECTED!",
  "WIFI DISCONNECTED!",
  "NPM AUDIT FAILED!",
  "UNDEFINED IS NOT A FUNCTION!"
];

type EndingType = 'PACIFIST' | 'GENOCIDE';

const bgmTrackFor = (route: GameRoute): BgmTrack => {
  if (route === GameRoute.PACIFIST) return 'PACIFIST';
  if (route === GameRoute.GENOCIDE) return 'GENOCIDE';
  return 'NEUTRAL';
};

const App: React.FC = () => {
  const [visitCount, setVisitCount] = useState<number>(0);
  const [city, setCity] = useState<string | null>(null);
  const [hasStarted, setHasStarted] = useState<boolean>(false);
  const [view, setView] = useState<ViewState>(ViewState.INTRO);
  const [showControls, setShowControls] = useState<boolean>(false);
  const [isAttacked, setIsAttacked] = useState<boolean>(false);
  const [damageMsg, setDamageMsg] = useState<string>('');
  const [currentHpValue, setCurrentHpValue] = useState<number>(MAX_HP);
  const [showSpeechBubble, setShowSpeechBubble] = useState<boolean>(true);
  const [avatarMessage, setAvatarMessage] = useState<string | null>(null);
  const [avatarImportant, setAvatarImportant] = useState<boolean>(false);
  const [avatarClickCount, setAvatarClickCount] = useState<number>(0);

  // Keyboard cursor (2x2 menu, row-major)
  const [cursor, setCursor] = useState<number>(0);
  const [transitioning, setTransitioning] = useState<boolean>(false);
  const [ending, setEnding] = useState<EndingType | null>(null);
  const [bgmMuted, setBgmMutedState] = useState<boolean>(isBgmMuted());
  const [sfxMuted, setSfxMutedState] = useState<boolean>(isSfxMuted());
  const [blockedMessage, setBlockedMessage] = useState<string | null>(null);
  const [routeFlash, setRouteFlash] = useState<boolean>(false);
  const [routeFlip, setRouteFlip] = useState<boolean>(false);

  // Secret route sequence tracking
  const [buttonSequence, setButtonSequence] = useState<ViewState[]>([]);
  const [secretUnlocked, setSecretUnlocked] = useState<boolean>(false);

  // Ref to prevent double-counting in React Strict Mode
  const hasIncrementedRef = useRef(false);
  const transitionTimeoutRef = useRef<number | null>(null);
  const sequenceRef = useRef<ViewState[]>([]);
  const avatarMessageTimerRef = useRef<number | null>(null);

  // Keep the audio context usable after tab switches or autoplay suspension.
  useEffect(() => {
    const resume = () => { void ensureContext(); };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void ensureContext();
      }
    };
    window.addEventListener('pointerdown', resume, { passive: true });
    window.addEventListener('keydown', resume);
    window.addEventListener('touchstart', resume, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pointerdown', resume);
      window.removeEventListener('keydown', resume);
      window.removeEventListener('touchstart', resume);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  // Load visit count and city from localStorage, and fetch city if not found
  useEffect(() => {
    // Visit Count Logic - increment only once (prevent double-counting in Strict Mode)
    if (!hasIncrementedRef.current) {
      const storedVisitCount = localStorage.getItem('visit_count');
      const count = storedVisitCount ? parseInt(storedVisitCount, 10) : 0;
      const newCount = count + 1;
      setVisitCount(newCount);
      localStorage.setItem('visit_count', newCount.toString());
      hasIncrementedRef.current = true;
    } else {
      // Just load the count without incrementing
      const storedVisitCount = localStorage.getItem('visit_count');
      const count = storedVisitCount ? parseInt(storedVisitCount, 10) : 1;
      setVisitCount(count);
    }

    // City Logic
    const storedCity = localStorage.getItem('user_city');
    if (storedCity) {
      setCity(storedCity);
    } else {
      fetch('https://ipapi.co/json/')
        .then(res => res.json())
        .then(data => {
          if (data && data.city) {
            setCity(data.city);
            localStorage.setItem('user_city', data.city);
          }
        })
        .catch(err => console.error('Failed to fetch city:', err));
    }

    // Set initial avatar URL
  }, []);

  // Auto-hide speech bubble after 10 seconds
  useEffect(() => {
    const timer = setTimeout(() => {
      setShowSpeechBubble(false);
    }, 10000);
    return () => clearTimeout(timer);
  }, []);

  const getVisitMessage = (count: number) => {
    if (count === 1) return 'Greetings. I see you have fallen into my code.';
    if (count === 2) return 'You came back. I knew you would.';
    if (count === 3) return 'Third time. Looking for secrets?';
    if (count === 4) return 'Four times. Don\'t you have work to do?';
    if (count === 5) return 'Five times? You really like checking my stats.';
    if (count < 10) return `Visit #${count}. You are filled with DETERMINATION.`;
    if (count < 20) return `${count} times... I guess we're friends now.`;
    if (count < 50) return 'You know this portfolio better than I do.';
    return '...You really have nothing better to do, do you?';
  };

  // Avatar source - always use user's image
  const avatarSrc = pixelUser;

  // Route State
  const [gameRoute, setGameRoute] = useState<GameRoute>(GameRoute.NEUTRAL);
  const isGenocide = gameRoute === GameRoute.GENOCIDE;
  const isPacifist = gameRoute === GameRoute.PACIFIST;
  const isCritical = currentHpValue === 1 && !isGenocide;

  // Drive the BGM from the current route.
  useEffect(() => {
    if (!hasStarted) return;
    void startBgm(bgmTrackFor(gameRoute));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasStarted]);

  useEffect(() => {
    if (!hasStarted) return;
    setBgmTrack(view === ViewState.SECRET ? 'SECRET' : bgmTrackFor(gameRoute));
  }, [gameRoute, hasStarted, view]);

  useEffect(() => {
    if (!hasStarted) return;
    if (gameRoute === GameRoute.GENOCIDE) {
      unlockAchievement('genocide');
      setRouteFlash(true);
      const flashTimer = window.setTimeout(() => setRouteFlash(false), 600);
      return () => window.clearTimeout(flashTimer);
    }
  }, [gameRoute, hasStarted]);

  const transitionTo = (target: ViewState, glitch = false) => {
    // Retarget instead of dropping the click while a previous transition runs.
    if (glitch) {
      playGlitch();
    } else {
      playConfirm();
    }
    setTransitioning(true);
    if (transitionTimeoutRef.current) window.clearTimeout(transitionTimeoutRef.current);
    transitionTimeoutRef.current = window.setTimeout(() => {
      setView(target);
      setTransitioning(false);
    }, 220);
  };

  const handleStart = async () => {
    await ensureContext();
    setHasStarted(true);
    playEncounterSequence();
  };

  // Simulate intro animation timeline
  useEffect(() => {
    if (hasStarted && view === ViewState.INTRO && !showControls && gameRoute !== GameRoute.GENOCIDE) {
      const timer = setTimeout(() => {
        setShowControls(true);
      }, 2500);
      return () => clearTimeout(timer);
    }
  }, [hasStarted, view, showControls, gameRoute]);

  const showAvatarLine = (text: string, important: boolean, duration: number) => {
    setAvatarMessage(text);
    setAvatarImportant(important);
    if (avatarMessageTimerRef.current) {
      window.clearTimeout(avatarMessageTimerRef.current);
    }
    avatarMessageTimerRef.current = window.setTimeout(() => {
      setAvatarMessage(null);
      setAvatarImportant(false);
      avatarMessageTimerRef.current = null;
    }, duration);
  };

  const handleAvatarClick = () => {
    if (isGenocide) return;
    playSelect();

    const nextCount = avatarClickCount + 1;
    setAvatarClickCount(nextCount);

    // Every fifth click reveals a hint about the secret route.
    if (nextCount % 5 === 0) {
      const hint = AVATAR_HINTS[Math.floor(nextCount / 5 - 1) % AVATAR_HINTS.length];
      showAvatarLine(hint, true, 4000);
      return;
    }

    // The first three clicks of a first visit are a proper introduction.
    if (visitCount <= 1 && nextCount <= 3) {
      const line = FIRST_MEETING_LINES[Math.floor(Math.random() * FIRST_MEETING_LINES.length)];
      showAvatarLine(line, false, 3000);
      return;
    }

    // Occasionally guess the visitor's visit number to surprise them.
    if (visitCount > 1 && Math.random() < 0.3) {
      showAvatarLine(`This is your ${ordinal(visitCount)} visit, isn't it?`, true, 4000);
      return;
    }

    // Hints get stronger the more the avatar is pressed in one session.
    const pool = nextCount <= 4
      ? AVATAR_LINES_SUBTLE
      : nextCount <= 9
        ? AVATAR_LINES_MEDIUM
        : AVATAR_LINES_STRONG;
    const line = pool[Math.floor(Math.random() * pool.length)];
    showAvatarLine(line, false, 3000);
  };

  const handleHomeClick = () => {
    // In Genocide mode the name button becomes a TRUE RESET.
    if (isGenocide) {
      handleReturnTitle();
      return;
    }
    if (view !== ViewState.INTRO) {
      transitionTo(ViewState.INTRO);
    }
  };

  const handleAttack = () => {
    if (isGenocide) return;

    // Pick a random pain
    const pain = WEB_DEV_PAINS[Math.floor(Math.random() * WEB_DEV_PAINS.length)];
    setDamageMsg(pain);

    playDamage();
    setIsAttacked(true);

    const newHp = currentHpValue - DAMAGE_PER_HIT;
    setCurrentHpValue(newHp);

    if (newHp === 1) {
      playHeartbeat();
      showAvatarLine(CRITICAL_LINE, true, 4500);
    }

    if (newHp <= 0) {
      // Start the flip first, then swap the route while the screen is edge-on.
      setTimeout(() => {
        setRouteFlip(true);
        window.setTimeout(() => {
          setGameRoute(GameRoute.GENOCIDE);
          playGlitch();
          setShowControls(true); // Keep controls shown in Genocide
          setView(ViewState.INTRO);
        }, 360);
        window.setTimeout(() => setRouteFlip(false), 820);
      }, 900);
    }

    // Reset animation state after duration (longer now to read text)
    setTimeout(() => {
      setIsAttacked(false);
    }, 1200);
  };

  const handleReturnTitle = () => {
    playSave();

    // Count resets for this browser session and answer accordingly.
    const storedResets = typeof sessionStorage !== 'undefined'
      ? Number(sessionStorage.getItem(RESET_COUNT_KEY) ?? '0')
      : 0;
    const nextResetCount = Number.isFinite(storedResets) ? storedResets + 1 : 1;
    try {
      sessionStorage.setItem(RESET_COUNT_KEY, String(nextResetCount));
    } catch {
      // ignore storage errors
    }
    const lineIndex = Math.min(nextResetCount - 1, RESET_LINES.length - 1);
    showAvatarLine(RESET_LINES[Math.max(0, lineIndex)], nextResetCount >= 2, 4500);
    if (nextResetCount >= 3) {
      unlockAchievement('reset-repeat');
    }

    setEnding(null);
    setGameRoute(GameRoute.NEUTRAL);
    setCurrentHpValue(MAX_HP);
    setView(ViewState.INTRO);
    setSecretUnlocked(false);
    sequenceRef.current = [];
    setButtonSequence([]);
    setTransitioning(false);
    setShowControls(false);
    setCursor(0);
    setBlockedMessage(null);
  };

  const handlePacifistTrigger = () => {
    unlockAchievement('pacifist');
    setGameRoute(GameRoute.PACIFIST);
    setEnding('PACIFIST');
  };

  const handleToggleBgm = () => {
    const nextMuted = toggleBgmMuted();
    setBgmMutedState(nextMuted);
    if (hasStarted) {
      void startBgm(bgmTrackFor(gameRoute));
    }
  };

  const handleToggleSfx = () => {
    const nextMuted = toggleSfxMuted();
    setSfxMutedState(nextMuted);
    if (!nextMuted) {
      playConfirm();
    }
  };

  // Handle view change with sequence tracking
  const handleViewChange = (newView: ViewState) => {
    if (ending) return;

    // Already on this section
    if (newView === view && newView !== ViewState.SECRET) return;

    // The sequence must keep working after the room has been unlocked once,
    // otherwise leaving the room makes it unreachable until a page reload.
    if (newView === ViewState.SECRET) {
      transitionTo(newView);
      return;
    }

    // Use a ref so rapid clicks do not read a stale sequence.
    const newSequence = [...sequenceRef.current, newView];
    sequenceRef.current = newSequence;
    setButtonSequence(newSequence);

    // Check if the correct sequence is completed: ACT → ITEM → MERCY → FIGHT
    const correctSequence = [ViewState.ACT, ViewState.ITEM, ViewState.MERCY, ViewState.FIGHT];
    const lastFour = newSequence.slice(-4);

    if (lastFour.length === 4 &&
      lastFour[0] === correctSequence[0] &&
      lastFour[1] === correctSequence[1] &&
      lastFour[2] === correctSequence[2] &&
      lastFour[3] === correctSequence[3]) {
      if (isGenocide) {
        setBlockedMessage('* NO ONE LEFT.');
        window.setTimeout(() => setBlockedMessage(null), 2400);
        return;
      }
      // Secret unlocked!
      unlockAchievement('secret-route');
      setSecretUnlocked(true);
      transitionTo(ViewState.SECRET, true);
      return;
    }

    // Normal view change
    transitionTo(newView);
  };

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      const key = event.key.toLowerCase();

      // Let modals (reset confirmation, etc.) own the keyboard.
      if (document.body.getAttribute('data-modal') === 'open') {
        return;
      }

      if (key === 'm') {
        event.preventDefault();
        handleToggleBgm();
        return;
      }

      if (ending) return;

      if (isTyping() && (key === 'enter' || key === 'z' || key === ' ' || key === 'x' || key === 'escape')) {
        event.preventDefault();
        if (key === 'x' || key === 'escape') {
          skipTyping();
          return;
        }
        skipTyping();
        return;
      }

      if (transitioning) return;

      if (!hasStarted) {
        if (key === 'enter' || key === 'z' || key === ' ') {
          event.preventDefault();
          void handleStart();
        }
        return;
      }

      // Desktop renders a single 4-column row, mobile a 2x2 grid.
      const isWideLayout = window.matchMedia('(min-width: 768px)').matches;
      const moveCursor = (next: number) => {
        if (next === cursor) return;
        setCursor(next);
        playMenuMove();
      };

      if (key === 'arrowleft' || key === 'a') {
        event.preventDefault();
        if (isWideLayout) {
          moveCursor(Math.max(0, cursor - 1));
        } else if (cursor % 2 === 1) {
          moveCursor(cursor - 1);
        }
        return;
      }

      if (key === 'arrowright' || key === 'd') {
        event.preventDefault();
        if (isWideLayout) {
          moveCursor(Math.min(VIEW_ORDER.length - 1, cursor + 1));
        } else if (cursor % 2 === 0) {
          moveCursor(cursor + 1);
        }
        return;
      }

      if (key === 'arrowup' || key === 'w') {
        event.preventDefault();
        if (!isWideLayout && cursor >= 2) {
          moveCursor(cursor - 2);
        }
        return;
      }

      if (key === 'arrowdown' || key === 's') {
        event.preventDefault();
        if (!isWideLayout && cursor < 2) {
          moveCursor(cursor + 2);
        }
        return;
      }

      if (key === 'enter' || key === 'z' || key === ' ') {
        event.preventDefault();
        const targetView = VIEW_ORDER[cursor];
        if (targetView !== view) {
          handleViewChange(targetView);
        }
        return;
      }

      if (key === 'x' || key === 'escape') {
        event.preventDefault();
        handleHomeClick();
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor, ending, transitioning, hasStarted, view, gameRoute, buttonSequence, secretUnlocked]);

  const renderContent = () => {
    switch (view) {
      case ViewState.INTRO:
        return (
          <div className={`flex flex-col h-full justify-center transition-all duration-100 ${isAttacked ? 'animate-shake' : ''}`}>
            <div className="flex flex-col md:flex-row items-center md:items-start gap-6 md:gap-12 mb-4 overflow-visible">
              {/* Avatar Column */}
              <div className="flex flex-col items-center gap-6 shrink-0 mx-auto md:mx-0 overflow-visible">
                <div className="relative group overflow-visible">
                  <button
                    type="button"
                    onClick={handleAvatarClick}
                    disabled={isGenocide}
                    aria-label={isGenocide ? undefined : 'Talk to the developer'}
                    title={isGenocide ? undefined : 'Talk to me'}
                    className={`mx-auto w-48 h-48 sm:w-72 sm:h-72 md:w-52 md:h-52 lg:w-52 lg:h-52 relative border-4 ${isGenocide ? 'border-ut-red' : 'border-white hover:border-ut-yellow cursor-pointer'} bg-black p-2 transition-all duration-75`}
                    style={{
                      filter: isAttacked ? 'sepia(1) saturate(5) hue-rotate(-50deg) contrast(1.5)' : 'none',
                      transform: isAttacked ? 'translateX(-4px)' : 'none'
                    }}
                  >
                    {/* Avatar logic: Disappear on Genocide, Happy on Pacifist */}
                    {isGenocide ? (
                      <div className="w-full h-full bg-black flex items-center justify-center">
                        <span className="font-pixel text-ut-red text-xs animate-pulse">NO SIGNAL</span>
                      </div>
                    ) : (
                      <img
                        src={avatarSrc}
                        alt="Player Avatar"
                        className={`w-full h-full object-contain ${!isAttacked ? 'animate-float' : ''}`}
                        style={{
                          imageRendering: 'pixelated',
                          filter: isPacifist ? 'brightness(1.2) sepia(0.2)' : 'none'
                        }}
                      />
                    )}
                  </button>

                  {/* Important hint marker */}
                  {avatarImportant && !isGenocide && (
                    <div className="absolute top-2 right-0 z-[70] pointer-events-none animate-bounce">
                      <div className="relative">
                        <div className="w-10 h-10 rounded-md bg-ut-yellow border-2 border-black flex items-center justify-center shadow-[0_0_12px_rgba(250,204,21,0.8)]">
                          <span className="font-8bit text-lg leading-none text-black">!</span>
                        </div>

                      </div>
                    </div>
                  )}

                  {/* Speech Bubble - Undertale Style */}
                  {!isGenocide && (avatarMessage || showSpeechBubble) && (
                    <div className="relative z-20 pointer-events-none mx-auto mt-1.5 mb-1 w-fit max-w-[280px] md:absolute md:left-full md:top-0 md:ml-4 md:mt-0 md:mb-0 sm:max-w-[200px] md:w-max md:max-w-none lg:max-w-none">
                      <div className={`bg-black border-2 px-3 py-1 sm:px-2.5 sm:py-1 md:px-4 md:py-2 lg:px-4 lg:py-2 rounded-lg shadow-lg ${avatarImportant ? 'border-ut-yellow shadow-[0_0_20px_rgba(250,204,21,0.5)]' : 'border-white'}`}>
                        <span className={`font-pixel text-[11px] leading-snug sm:text-[11px] sm:leading-snug md:text-sm md:leading-normal lg:text-sm lg:leading-normal ${avatarImportant ? 'text-ut-yellow' : 'text-white'}`}>
                          * {avatarMessage ?? getVisitMessage(visitCount)}
                        </span>
                      </div>
                      {/* Triangle pointer (pointing left, desktop only) */}
                      <div className="hidden md:block absolute left-0 top-4 -translate-x-2">
                        <div className="w-0 h-0 border-t-[8px] border-t-transparent border-r-[8px] border-r-white border-b-[8px] border-b-transparent"></div>
                        <div className="absolute left-[2px] top-1/2 -translate-y-1/2 w-0 h-0 border-t-[6px] border-t-transparent border-r-[6px] border-r-black border-b-[6px] border-b-transparent"></div>
                      </div>
                    </div>
                  )}

                  {/* Name Tag */}
                  <div className={`relative z-10 mx-auto mt-2 w-48 sm:w-72 md:w-52 lg:w-52 text-center bg-black border-2 ${isGenocide ? 'border-ut-red' : 'border-white'} px-2 md:px-3 py-1 whitespace-nowrap`}>
                    <span className={`font-8bit text-[9px] md:text-xs leading-tight ${isGenocide ? 'text-ut-red' : 'text-ut-yellow'} uppercase`}>
                      {isGenocide ? 'ENEMY' : PLAYER_ROLE}
                    </span>
                  </div>
                </div>

                {/* FIGHT Button */}
                {!isGenocide && !isPacifist && (
                  <div className={`w-full overflow-hidden transition-all duration-1000 ease-out ${showControls ? 'opacity-100 max-h-20 mt-2' : 'opacity-0 max-h-0 mt-0'}`}>
                    <button
                      onClick={handleAttack}
                      className="border-2 border-ut-red px-6 py-2 hover:bg-ut-red group transition-colors flex items-center justify-center gap-2 w-full"
                      onMouseEnter={() => playMenuMove()}
                      tabIndex={showControls ? 0 : -1}
                    >
                      <Swords size={20} className="shrink-0 text-ut-red group-hover:text-black" strokeWidth={2.5} />
                      <span className="font-8bit text-ut-red group-hover:text-black text-sm md:text-base tracking-widest">
                        FIGHT
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {/* Stats / Bio Section */}
              <div className="flex-1 space-y-4 max-w-md w-full pt-[18px]">
                <div className={`border-b ${isGenocide ? 'border-ut-red' : 'border-white/20'} pb-2`}>
                  <h1 className={`font-8bit text-2xl md:text-3xl ${isGenocide ? 'text-ut-red animate-glitch' : 'text-ut-yellow'} mb-2`}>
                    {isGenocide ? 'UNKNOWN' : PLAYER_NAME}
                  </h1>
                  <div className={`flex justify-between font-pixel ${isGenocide ? 'text-ut-red' : 'text-gray-400'} text-sm md:text-base lg:text-base`}>
                    <span>{isGenocide ? 'LV 99' : `LV ${PLAYER_LV}`}</span>
                    <span>{isGenocide ? 'LOC: VOID' : `LOC: ${city || PLAYER_LOCATION}`}</span>
                  </div>
                </div>

                <div className="space-y-2">
                  {isGenocide ? (
                    <div className="font-pixel text-ut-red animate-pulse">
                      * DETERMINATION EXTRACTED.<br />
                      * FILE CORRUPTED.
                    </div>
                  ) : PLAYER_TRAITS.map((trait, index) => (
                    <div key={index} className="flex items-start gap-3">
                      <div className="pt-1.5 shrink-0">
                        <div className="w-1.5 h-1.5 bg-white animate-pulse"></div>
                      </div>
                      <Typewriter
                        text={trait}
                        speed={30}
                        className="text-sm sm:text-base md:text-lg lg:text-lg text-white"
                        enableSound={false}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="text-center border-t-2 border-dashed border-gray-700 pt-3 min-h-[48px] flex flex-col justify-center">
              {isAttacked ? (
                <div className="flex flex-col items-center animate-pulse">
                  <span className="font-pixel text-ut-red text-lg md:text-xl whitespace-nowrap">
                    * {damageMsg}
                  </span>
                  <span className="font-8bit text-ut-red text-sm mt-1">
                    -{DAMAGE_PER_HIT} HP
                  </span>
                </div>
              ) : (
                <Typewriter
                  text={isGenocide
                    ? "* (The developer turned to dust.)"
                    : (isCritical
                      ? "* The developer is on their knees, begging."
                      : (isPacifist ? "* The developer is happy!" : "* You encountered a wild developer!"))}
                  speed={40}
                  className={`font-pixel ${isGenocide ? 'text-ut-red' : 'text-ut-gray'}`}
                  enableSound={true}
                />
              )}
            </div>
          </div>
        );
      case ViewState.FIGHT:
        return <FightView route={gameRoute} />;
      case ViewState.ACT:
        return <ActView route={gameRoute} />;
      case ViewState.ITEM:
        return <ItemView route={gameRoute} />;
      case ViewState.MERCY:
        return <MercyView route={gameRoute} onPacifistTrigger={handlePacifistTrigger} />;
      case ViewState.SECRET:
        return <SecretView route={gameRoute} onClose={handleHomeClick} />;
      default:
        return null;
    }
  };

  if (!hasStarted) {
    return (
      <div
        className="min-h-screen bg-black text-white flex flex-col items-center justify-center cursor-pointer select-none"
        onClick={handleStart}
      >
        <div className="text-center space-y-6">
          <p className="font-8bit text-gray-500 text-xs tracking-widest mb-4">
            {INTRO_TITLE}
          </p>

          <h1 className="font-8bit text-xl md:text-5xl text-ut-yellow tracking-wider animate-pulse">
            THE FALLEN ENGINEER
          </h1>

          <p className="font-8bit text-sm text-white mt-4">
            {INTRO_SUBTITLE}
          </p>

          <div className="mt-16 animate-bounce">
            <p className="font-8bit text-xs text-gray-400">
              <span className="text-red-500 mr-2 text-base">❤</span>
              {INTRO_START_TEXT}
            </p>
          </div>
          <p className="font-pixel text-[10px] text-gray-600 mt-6">
            Z / ENTER to start · M to toggle BGM
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen bg-black text-white p-4 md:p-8 flex flex-col items-center justify-center font-sans overflow-x-hidden ${isAttacked ? 'animate-shake' : ''} ${routeFlip ? 'animate-flip' : ''}`}
      style={routeFlip ? { perspective: '1200px' } : undefined}
    >

      {isGenocide && <div className="scanlines"></div>}

      {/* Save Point (Guestbook) */}
      <SavePoint />

      {/* Audio controls */}
      <div className={`fixed bottom-4 left-6 z-40 flex items-center gap-5 font-pixel text-xs ${isGenocide ? 'text-ut-red' : 'text-gray-500'}`}>
        <button
          type="button"
          onClick={handleToggleBgm}
          className="hover:text-ut-yellow transition-colors"
          title="Toggle BGM (M)"
          aria-label={`Toggle background music (currently ${bgmMuted ? 'off' : 'on'})`}
        >
          ♪ BGM: {bgmMuted ? 'OFF' : 'ON'}
        </button>
        <button
          type="button"
          onClick={handleToggleSfx}
          className="hover:text-ut-yellow transition-colors"
          title="Toggle sound effects"
          aria-label={`Toggle sound effects (currently ${sfxMuted ? 'off' : 'on'})`}
        >
          ♪ SFX: {sfxMuted ? 'OFF' : 'ON'}
        </button>
      </div>

      {/* Main Container */}
      <div className="w-full max-w-4xl flex flex-col gap-6 relative z-10">

        {/* Top Stats Row */}
        <div className={`overflow-hidden transition-all duration-1000 ease-out ${showControls ? 'opacity-100 max-h-20 mb-4' : 'opacity-0 max-h-0 mb-0'}`}>
          <div className="flex flex-wrap justify-between items-center font-8bit text-xs md:text-sm px-2 select-none">
            <div className="flex gap-4 md:gap-8">
              <button
                onClick={handleHomeClick}
                onMouseEnter={() => playMenuMove()}
                className={`${isGenocide ? 'text-ut-red' : 'hover:text-ut-yellow'} transition-colors flex items-center gap-2 group cursor-pointer`}
                title="Return to Intro"
                tabIndex={showControls ? 0 : -1}
              >
                <span className="group-hover:animate-pulse underline decoration-dashed decoration-1 underline-offset-4">
                  {isGenocide ? 'RESET' : PLAYER_NAME}
                </span>
              </button>
              <span className={isGenocide ? 'text-ut-red' : ''}>
                {isGenocide ? 'LV 99' : `LV ${PLAYER_LV}`}
              </span>
            </div>
            <div className="flex items-center gap-2 md:gap-4">
              <span className={`text-xs ${isGenocide ? 'text-ut-red' : ''}`}>HP</span>
              <div className={`w-24 md:w-48 h-4 md:h-5 ${isGenocide ? 'bg-ut-red border-ut-red' : 'bg-ut-red border-white/20'} ${isCritical ? 'animate-pulse' : ''} flex items-center relative border-2`}>
                <div
                  className={`absolute top-0 left-0 h-full ${isGenocide ? 'bg-black' : 'bg-ut-yellow'} transition-all duration-300`}
                  style={{ width: `${Math.max(0, (currentHpValue / MAX_HP) * 100)}%` }}
                ></div>
                <div className={`z-10 text-[10px] text-white mix-blend-difference w-full text-center font-bold leading-none ${isCritical ? 'animate-pulse' : ''}`}>
                  {isCritical ? 'CRITICAL' : `${Math.max(0, currentHpValue)} / ${MAX_HP}`}
                </div>
              </div>

            </div>
          </div>
        </div>

        {/* Main Display Area */}
        <div
          className={`relative w-full border-4 ${isGenocide ? 'border-ut-red animate-pulse' : 'border-white'} min-h-[420px] ${view === ViewState.SECRET ? 'md:h-auto lg:h-auto' : 'md:h-[480px] lg:h-[480px]'} p-4 md:p-6 bg-black overflow-hidden`}
          onClick={() => { if (isTyping()) skipTyping(); }}
        >
          {(view !== ViewState.INTRO) && (
            <div className={`absolute top-0 left-0 ${isGenocide ? 'bg-ut-red text-black' : 'bg-white text-black'} px-2 py-1 font-8bit text-xs`}>
              MODE: {isGenocide ? 'EXECUTION' : view}
            </div>
          )}
          <div className="font-pixel text-xl md:text-2xl leading-loose text-white h-full overflow-y-auto pr-2 custom-scrollbar">
            {renderContent()}
          </div>
        </div>

        {/* Control Menu */}
        <div className={`grid grid-cols-2 md:grid-cols-4 gap-4 transition-opacity duration-1000 ${showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
          <BattleButton
            label={isGenocide ? "VICTIMS" : "PROJECTS"}
            iconColor="text-ut-red"
            isActive={view === ViewState.FIGHT}
            isSelected={cursor === 0}
            onHover={() => setCursor(0)}
            onClick={() => handleViewChange(ViewState.FIGHT)}
            colorClass="text-ut-red"
          />
          <BattleButton
            label={isGenocide ? "EXP" : "SKILLS"}
            iconColor="text-blue-400"
            isActive={view === ViewState.ACT}
            isSelected={cursor === 1}
            onHover={() => setCursor(1)}
            onClick={() => handleViewChange(ViewState.ACT)}
            colorClass="text-blue-400"
          />
          <BattleButton
            label={isGenocide ? "LV" : "HISTORY"}
            iconColor="text-orange-400"
            isActive={view === ViewState.ITEM}
            isSelected={cursor === 2}
            onHover={() => setCursor(2)}
            onClick={() => handleViewChange(ViewState.ITEM)}
            colorClass="text-orange-400"
          />
          <BattleButton
            label={isGenocide ? "NOBODY" : "CONTACT"}
            iconColor="text-ut-yellow"
            isActive={view === ViewState.MERCY}
            isSelected={cursor === 3}
            onHover={() => setCursor(3)}
            onClick={() => handleViewChange(ViewState.MERCY)}
            colorClass="text-ut-yellow"
          />
        </div>

        {/* Footer Hint */}
        <div className={`overflow-hidden transition-all duration-1000 ease-out ${showControls ? 'opacity-100 max-h-12 mt-8' : 'opacity-0 max-h-0 mt-0'}`}>
          <div className="text-center">
            <p className={`font-pixel text-sm animate-pulse ${isGenocide ? 'text-ut-red' : 'text-gray-500'}`}>
              {isGenocide
                ? "* (Nothing left to see here.)"
                : "* ARROWS: MOVE | Z: OK | X: BACK | M: BGM"
              }
            </p>
          </div>
        </div>

        {/* Undertale Tribute */}
        <div className={`overflow-hidden transition-all duration-1000 ease-out ${showControls ? 'opacity-100 max-h-8 mt-4' : 'opacity-0 max-h-0 mt-0'}`}>
          <div className="text-center">
            <p className={`font-pixel text-xs ${isGenocide ? 'text-ut-red/50' : 'text-gray-600'}`}>
              Inspired by UNDERTALE by Toby Fox
            </p>
          </div>
        </div>

      </div>

      {/* Blocked secret message */}
      {blockedMessage && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[95] bg-black border-2 border-ut-red text-ut-red font-pixel text-sm px-4 py-2">
          {blockedMessage}
        </div>
      )}

      {/* Route change flash */}
      {routeFlash && <div className="fixed inset-0 z-[90] pointer-events-none bg-ut-red/10 animate-pulse" />}

      {/* Low HP vignette */}
      {isCritical && (
        <div className="fixed inset-0 z-[85] pointer-events-none animate-pulse bg-[radial-gradient(circle_at_center,transparent_35%,rgba(255,0,0,0.30)_100%)]" />
      )}

      {/* Transition curtain */}
      <div className={`fixed inset-0 bg-black z-[98] pointer-events-none transition-opacity duration-200 ${transitioning ? 'opacity-100' : 'opacity-0'}`} />

      {/* Ending */}
      {ending && <Ending type={ending} onReturnTitle={handleReturnTitle} />}
    </div>
  );
};

export default App;
