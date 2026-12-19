import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Easing,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import * as Location from 'expo-location';
import { Feather } from '@expo/vector-icons';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  Line,
  LinearGradient as SvgLinearGradient,
  Path,
  RadialGradient,
  Stop,
} from 'react-native-svg';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const MUNICIPALITIES = [
  { id: 'buenavista', name: 'Buenavista', lat: 10.7011, lon: 122.6275 },
  { id: 'jordan', name: 'Jordan', lat: 10.6153, lon: 122.5792 },
  { id: 'nueva-valencia', name: 'Nueva Valencia', lat: 10.5280, lon: 122.5385 },
  { id: 'san-lorenzo', name: 'San Lorenzo', lat: 10.5881, lon: 122.7019 },
  { id: 'sibunag', name: 'Sibunag', lat: 10.5008, lon: 122.6504 },
];

const OPEN_METEO_URL =
  `https://api.open-meteo.com/v1/forecast` +
  `?latitude=${MUNICIPALITIES.map((m) => m.lat.toFixed(4)).join(',')}` +
  `&longitude=${MUNICIPALITIES.map((m) => m.lon.toFixed(4)).join(',')}` +
  `&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day` +
  `&hourly=temperature_2m,precipitation_probability,weather_code,is_day` +
  `&timezone=Asia%2FManila&forecast_days=2`;

const THEMES = {
  dark: {
    primary: '#F8FAFC',
    secondary: 'rgba(226, 232, 240, 0.78)',
    muted: 'rgba(203, 213, 225, 0.64)',
    divider: 'rgba(255, 255, 255, 0.14)',
    accent: '#7DD3FC',
    glassFill: 'rgba(15, 23, 42, 0.34)',
    glassBorder: 'rgba(255, 255, 255, 0.16)',
    glassTop: 'rgba(255, 255, 255, 0.24)',
    blurIntensity: 34,
    blurTint: 'dark',
    badges: {
      Normal: { bg: 'rgba(52, 211, 153, 0.18)', border: 'rgba(52, 211, 153, 0.36)', text: '#6EE7B7' },
      Caution: { bg: 'rgba(251, 191, 36, 0.18)', border: 'rgba(251, 191, 36, 0.36)', text: '#FDE68A' },
      Warning: { bg: 'rgba(248, 113, 113, 0.22)', border: 'rgba(248, 113, 113, 0.42)', text: '#FCA5A5' },
    },
  },
  light: {
    primary: '#0F172A',
    secondary: 'rgba(15, 23, 42, 0.72)',
    muted: 'rgba(15, 23, 42, 0.58)',
    divider: 'rgba(15, 23, 42, 0.12)',
    accent: '#0369A1',
    glassFill: 'rgba(255, 255, 255, 0.34)',
    glassBorder: 'rgba(255, 255, 255, 0.62)',
    glassTop: 'rgba(255, 255, 255, 0.85)',
    blurIntensity: 44,
    blurTint: 'light',
    badges: {
      Normal: { bg: 'rgba(16, 185, 129, 0.16)', border: 'rgba(5, 150, 105, 0.28)', text: '#047857' },
      Caution: { bg: 'rgba(245, 158, 11, 0.18)', border: 'rgba(217, 119, 6, 0.3)', text: '#B45309' },
      Warning: { bg: 'rgba(239, 68, 68, 0.16)', border: 'rgba(220, 38, 38, 0.3)', text: '#B91C1C' },
    },
  },
};

const SKY_PALETTES = {
  dark: {
    clear: ['#09132B', '#142952', '#1F4272'],
    partly_cloudy: ['#111B2E', '#1E314D', '#2C4669'],
    rain: ['#0D1524', '#1A2639', '#2A3B52'],
    storm: ['#080A14', '#16142C', '#242042'],
  },
  light: {
    clear: ['#2575E0', '#54A3F5', '#A5D6FF'],
    partly_cloudy: ['#4488D1', '#75ACE3', '#BED9F4'],
    rain: ['#4E6985', '#708AA6', '#A9BDD1'],
    storm: ['#2E3B52', '#475772', '#73849F'],
  },
};

const FALLBACK_PRESETS = {
  buenavista: { tempC: 29.4, feelsLikeC: 33.2, humidity: 82, windKmh: 19, rainChance: 65, weatherCode: 61 },
  jordan: { tempC: 30.8, feelsLikeC: 34.9, humidity: 76, windKmh: 15, rainChance: 30, weatherCode: 2 },
  'nueva-valencia': { tempC: 31.6, feelsLikeC: 35.4, humidity: 72, windKmh: 14, rainChance: 15, weatherCode: 0 },
  'san-lorenzo': { tempC: 28.2, feelsLikeC: 31.8, humidity: 86, windKmh: 24, rainChance: 85, weatherCode: 95 },
  sibunag: { tempC: 30.1, feelsLikeC: 34.0, humidity: 78, windKmh: 16, rainChance: 35, weatherCode: 2 },
};

const CLEAR_STARS = [
  [44, 76, 1.4, '#FFFFFF', 0.8], [92, 48, 1.1, '#DBEAFE', 0.65], [136, 108, 1.6, '#FFFFFF', 0.75],
  [188, 58, 1.2, '#E0F2FE', 0.6], [246, 86, 1.5, '#FFFFFF', 0.85], [294, 44, 1.2, '#FFFFFF', 0.55],
  [348, 122, 1.4, '#DBEAFE', 0.7], [68, 162, 1.1, '#FFFFFF', 0.5], [212, 148, 1.3, '#FFFFFF', 0.55],
  [310, 186, 1.1, '#E0F2FE', 0.45], [28, 238, 1.2, '#FFFFFF', 0.4], [154, 216, 1.0, '#FFFFFF', 0.45],
];

const PC_STARS = [
  [52, 64, 1.2, '#FFFFFF'], [122, 44, 1.4, '#DBEAFE'],
  [222, 60, 1.1, '#FFFFFF'], [344, 74, 1.3, '#FFFFFF'], [86, 126, 1.0, '#E0F2FE'],
];

const RAIN_STREAKS = [
  [48, 190], [96, 215], [152, 186], [214, 226], [268, 196], [330, 218],
  [72, 304], [176, 292], [292, 312], [354, 286], [118, 396], [240, 412],
];

const STORM_STREAKS = [
  [36, 184], [94, 210], [148, 188], [208, 224], [274, 196],
  [338, 216], [62, 306], [172, 296], [298, 312], [358, 292],
];

const SUN_RAYS = [
  [60, 12, 60, 21], [60, 99, 60, 108], [12, 60, 21, 60], [99, 60, 108, 60],
  [26, 26, 32.5, 32.5], [87.5, 87.5, 94, 94], [94, 26, 87.5, 32.5], [32.5, 87.5, 26, 94],
];

const getManilaHour = () => (new Date().getUTCHours() + 8) % 24;
const isDaytimeHour = (hour24) => hour24 >= 6 && hour24 < 18;

function parseHour24(isoString) {
  if (typeof isoString !== 'string') return null;
  const part = isoString.split('T')[1];
  const hour = part ? parseInt(part.slice(0, 2), 10) : NaN;
  return Number.isNaN(hour) ? null : hour;
}

function formatHourLabel(isoString) {
  const hour24 = parseHour24(isoString);
  if (hour24 === null) return isoString;
  return `${hour24 % 12 || 12} ${hour24 >= 12 ? 'PM' : 'AM'}`;
}

function formatTemp(tempC, unit) {
  return Math.round(unit === 'F' ? (tempC * 9) / 5 + 32 : tempC);
}

function mapWeatherCode(code) {
  if (code === 0 || code === 1) {
    return { category: 'clear', label: code === 0 ? 'Clear' : 'Mostly Clear', shortLabel: 'Clear' };
  }
  if (code === 2 || code === 3 || code === 45 || code === 48) {
    return {
      category: 'partly_cloudy',
      label: code === 2 ? 'Partly Cloudy' : code === 3 ? 'Overcast' : 'Misty',
      shortLabel: code === 2 ? 'Partly Cloudy' : 'Cloudy',
    };
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return {
      category: 'rain',
      label: code >= 80 ? 'Rain Showers' : code <= 57 ? 'Light Drizzle' : 'Rain',
      shortLabel: 'Rain',
    };
  }
  if (code === 95 || code === 96 || code === 99) {
    return { category: 'storm', label: 'Thunderstorm', shortLabel: 'Storm' };
  }
  return { category: 'partly_cloudy', label: 'Partly Cloudy', shortLabel: 'Cloudy' };
}

function getHeatTier(feelsLikeC) {
  if (feelsLikeC < 24) return 'Cool';
  if (feelsLikeC < 28) return 'Comfortable';
  if (feelsLikeC < 32) return 'Warm';
  if (feelsLikeC < 36) return 'Hot';
  if (feelsLikeC < 40) return 'Very Hot';
  return 'Extreme Heat';
}

function createFallbackWeatherMap() {
  const manilaHour = getManilaHour();
  const isDay = isDaytimeHour(manilaHour);
  return MUNICIPALITIES.reduce((acc, m) => {
    const p = FALLBACK_PRESETS[m.id];
    const hourly = Array.from({ length: 5 }, (_, idx) => {
      const i = idx + 1;
      const h = (manilaHour + i) % 24;
      const delta = i === 1 ? 0 : i <= 3 ? 1 : -1;
      return {
        time: `${h % 12 || 12} ${h >= 12 ? 'PM' : 'AM'}`,
        tempC: Math.round((p.tempC + delta * 0.8) * 10) / 10,
        rainChance: Math.max(5, Math.min(95, p.rainChance + (i % 2 === 0 ? 5 : -5))),
        weatherCode: p.weatherCode,
        isDay: isDaytimeHour(h),
      };
    });
    acc[m.id] = { ...p, isDay, hourly };
    return acc;
  }, {});
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getLocalAdvisory(municipalityId, weather) {
  const { category } = mapWeatherCode(weather.weatherCode);
  const isDay = weather.isDay !== false;
  const wind = Math.round(weather.windKmh);
  const rain = weather.rainChance;
  const feels = weather.feelsLikeC;
  const isRainy = category === 'rain' || rain >= 60;
  const isStorm = category === 'storm';
  const wharfName =
    municipalityId === 'jordan'
      ? 'Jordan Wharf'
      : municipalityId === 'buenavista'
        ? 'Buenavista Wharf'
        : 'Jordan & Buenavista';

  const level =
    isStorm || wind >= 30 || (isDay && feels >= 40)
      ? 'Warning'
      : isRainy || wind >= 18 || (isDay && feels >= 35)
        ? 'Caution'
        : 'Normal';

  let summary;
  if (isStorm) {
    summary = 'Thunderstorm active across the island; stay indoors and delay exposed coastal trips.';
  } else if (isRainy) {
    summary = isDay
      ? 'Passing showers expected across Guimaras; keep rain gear handy.'
      : 'Evening showers moving across Guimaras; expect wet coastal roads.';
  } else if (isDay && feels >= 35) {
    summary = 'High daytime heat index; hydrate often and limit midday sun exposure.';
  } else if (wind >= 18) {
    summary = `Breezy winds (${wind} km/h) along the strait; expect spray near coastal wharves.`;
  } else if (!isDay) {
    summary = 'Calm evening across Guimaras with comfortable night air and clear visibility.';
  } else {
    summary = 'Steady island breezes and clear visibility for coastal travel today.';
  }

  const wharfValue =
    isStorm || wind >= 30
      ? `Check Coast Guard & ${wharfName} boat advisories`
      : wind >= 18
        ? `Breezy & choppy near ${wharfName} (${wind} km/h)`
        : `Calm crossing at ${wharfName}`;

  const commuteIcon = isStorm || category === 'rain' || rain >= 50 ? 'umbrella' : 'navigation';
  const commuteValue = isStorm
    ? 'Avoid exposed roads; expect heavy downpours'
    : isRainy
      ? 'Bring rain gear; slick coastal curves'
      : rain >= 35
        ? 'Pack a light umbrella for brief showers'
        : 'Dry roads and clear visibility';

  const outdoorIcon = isDay ? 'thermometer' : 'moon';
  const outdoorValue = !isDay
    ? isStorm || category === 'rain'
      ? 'Best to stay indoors tonight'
      : feels >= 30
        ? 'Warm, humid night; wear light layers'
        : 'Comfortable evening air for outdoor plans'
    : feels >= 35
      ? 'Hydrate often; seek shade during peak heat'
      : feels >= 31
        ? 'Warm sun; bring water and sun protection'
        : 'Pleasant daytime warmth for island errands';

  return {
    level,
    summary,
    items: [
      { icon: 'compass', label: 'Wharf', value: wharfValue },
      { icon: commuteIcon, label: 'Commute', value: commuteValue },
      { icon: outdoorIcon, label: 'Outdoor', value: outdoorValue },
    ],
  };
}

function SkyBackdrop({ category, isDark, flashOpacity }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFillObject}>
      <Svg
        width={SCREEN_WIDTH}
        height={Math.max(SCREEN_HEIGHT, 840)}
        viewBox="0 0 390 844"
        preserveAspectRatio="xMidYMid slice"
      >
        <Defs>
          <RadialGradient id="skySunGlow" cx="82%" cy="12%" r="48%">
            <Stop offset="0%" stopColor={isDark ? '#8AB4F8' : '#FFF7C2'} stopOpacity={isDark ? '0.26' : '0.85'} />
            <Stop offset="55%" stopColor={isDark ? '#4F83CC' : '#FFE082'} stopOpacity={isDark ? '0.09' : '0.28'} />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </RadialGradient>
          <SvgLinearGradient id="skyCloudSoft" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={isDark ? '0.16' : '0.65'} />
            <Stop offset="100%" stopColor={isDark ? '#94B8E8' : '#D9ECFF'} stopOpacity={isDark ? '0.03' : '0.12'} />
          </SvgLinearGradient>
          <SvgLinearGradient id="skyRainCloud" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor={isDark ? '#475569' : '#CBD5E1'} stopOpacity={isDark ? '0.62' : '0.78'} />
            <Stop offset="100%" stopColor={isDark ? '#0F172A' : '#64748B'} stopOpacity="0.25" />
          </SvgLinearGradient>
          <SvgLinearGradient id="skyStormCloud" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor={isDark ? '#3B3663' : '#475569'} stopOpacity={isDark ? '0.85' : '0.78'} />
            <Stop offset="100%" stopColor={isDark ? '#090B16' : '#1E293B'} stopOpacity={isDark ? '0.45' : '0.35'} />
          </SvgLinearGradient>
        </Defs>

        {category === 'clear' && (
          <G>
            <Circle cx="320" cy="96" r="190" fill="url(#skySunGlow)" />
            {isDark ? (
              <G>
                {CLEAR_STARS.map(([cx, cy, r, fill, opacity], i) => (
                  <Circle key={i} cx={cx} cy={cy} r={r} fill={fill} opacity={opacity} />
                ))}
                <Path d="M312 72 A20 20 0 1 0 336 96 A16 16 0 1 1 312 72 Z" fill="#E2E8F0" opacity="0.35" />
              </G>
            ) : (
              <Circle cx="320" cy="96" r="44" fill="#FFFBEB" opacity="0.45" />
            )}
            <Path d="M-30 250 Q40 212 110 238 Q165 205 225 236 Q268 228 290 258 L-30 258 Z" fill="url(#skyCloudSoft)" />
            <Path d="M170 365 Q235 330 305 352 Q355 328 420 358 L420 385 L170 385 Z" fill="url(#skyCloudSoft)" opacity="0.7" />
          </G>
        )}

        {category === 'partly_cloudy' && (
          <G>
            <Circle cx="305" cy="110" r="175" fill="url(#skySunGlow)" />
            {isDark && (
              <G opacity="0.55">
                {PC_STARS.map(([cx, cy, r, fill], i) => (
                  <Circle key={i} cx={cx} cy={cy} r={r} fill={fill} />
                ))}
              </G>
            )}
            <Path d="M-30 175 C10 130 78 128 118 158 C154 126 226 132 254 172 C292 162 332 184 342 214 L-30 214 Z" fill="url(#skyCloudSoft)" />
            <Path d="M110 282 C152 240 220 238 262 266 C298 238 368 244 415 282 L415 318 L110 318 Z" fill="url(#skyCloudSoft)" opacity="0.88" />
            <Path d="M-40 420 C24 382 104 388 150 416 C196 394 252 406 286 438 L-40 438 Z" fill="url(#skyCloudSoft)" opacity="0.55" />
          </G>
        )}

        {category === 'rain' && (
          <G>
            <Path d="M-30 148 C18 96 96 92 146 130 C192 92 276 98 318 142 C356 128 398 148 420 182 L-30 182 Z" fill="url(#skyRainCloud)" />
            <Path d="M-40 232 C26 184 114 184 166 218 C218 184 310 188 362 224 C394 214 416 228 430 256 L-40 256 Z" fill="url(#skyRainCloud)" opacity="0.72" />
            <G stroke={isDark ? '#93C5FD' : '#E2EEFA'} strokeWidth="1.25" strokeLinecap="round" opacity={isDark ? '0.26' : '0.38'}>
              {RAIN_STREAKS.map(([x, y], i) => (
                <Line key={i} x1={x} y1={y} x2={x - 14} y2={y + 42} />
              ))}
            </G>
          </G>
        )}

        {category === 'storm' && (
          <G>
            <Path d="M-30 142 C24 84 108 82 162 122 C214 78 308 84 352 132 C384 118 408 136 426 172 L-30 172 Z" fill="url(#skyStormCloud)" />
            <Path d="M-40 228 C28 168 122 166 180 206 C238 166 328 172 378 214 C404 206 422 220 434 248 L-40 248 Z" fill="url(#skyStormCloud)" opacity="0.84" />
            <Path d="M278 164 L256 218 L272 218 L248 278 L286 210 L269 210 L292 164 Z" fill="#FDE68A" opacity={isDark ? '0.26' : '0.32'} />
            <Path d="M86 196 L74 232 L84 232 L70 268 L94 226 L83 226 L96 196 Z" fill="#E0E7FF" opacity={isDark ? '0.16' : '0.22'} />
            <G stroke={isDark ? '#A5B4FC' : '#E2E8F0'} strokeWidth="1.35" strokeLinecap="round" opacity={isDark ? '0.28' : '0.36'}>
              {STORM_STREAKS.map(([x, y], i) => (
                <Line key={i} x1={x} y1={y} x2={x - 18} y2={y + 50} />
              ))}
            </G>
          </G>
        )}
      </Svg>

      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFillObject, { backgroundColor: '#EEF2FF', opacity: flashOpacity }]}
      />
    </View>
  );
}

let svgUidCounter = 0;

function renderSparkle(cx, cy, r, fill, opacity = 0.95) {
  const d = `M${cx} ${cy - r} Q${cx} ${cy} ${cx + r} ${cy} Q${cx} ${cy} ${cx} ${cy + r} Q${cx} ${cy} ${cx - r} ${cy} Q${cx} ${cy} ${cx} ${cy - r} Z`;
  return <Path key={`sp-${cx}-${cy}`} d={d} fill={fill} opacity={opacity} />;
}

function renderRaindrop(x, y, fill, scale = 1) {
  const w = 6 * scale;
  const h = 19.5 * scale;
  const d = `M${x} ${y} C${x} ${y} ${x - w} ${y + 9.5 * scale} ${x - w} ${y + 13.5 * scale} C${x - w} ${y + 17 * scale} ${x - w * 0.55} ${y + h} ${x} ${y + h} C${x + w * 0.55} ${y + h} ${x + w} ${y + 17 * scale} ${x + w} ${y + 13.5 * scale} C${x + w} ${y + 9.5 * scale} ${x} ${y} ${x} ${y} Z`;
  return <Path key={`rd-${x}-${y}`} d={d} fill={fill} />;
}

function GlossyWeatherSvg({ category, isDay = true, size = 136 }) {
  const uidRef = useRef(null);
  if (!uidRef.current) {
    svgUidCounter += 1;
    uidRef.current = `w${svgUidCounter}`;
  }
  const p = uidRef.current;

  if (category === 'clear' && !isDay) {
    return (
      <Svg width={size} height={size} viewBox="0 0 120 120">
        <Defs>
          <RadialGradient id={`${p}-mg`} cx="48%" cy="50%" r="50%">
            <Stop offset="0%" stopColor="#93C5FD" stopOpacity="0.44" />
            <Stop offset="65%" stopColor="#60A5FA" stopOpacity="0.14" />
            <Stop offset="100%" stopColor="#3B82F6" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id={`${p}-mb`} cx="32%" cy="28%" r="72%">
            <Stop offset="0%" stopColor="#FFFFFF" />
            <Stop offset="42%" stopColor="#E2E8F0" />
            <Stop offset="82%" stopColor="#94A3B8" />
            <Stop offset="100%" stopColor="#64748B" />
          </RadialGradient>
          <SvgLinearGradient id={`${p}-ms`} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </SvgLinearGradient>
        </Defs>
        <Circle cx="56" cy="60" r="50" fill={`url(#${p}-mg)`} />
        <Path
          d="M66 25 C46 25 30 41 30 61 C30 81 46 97 66 97 C76.5 97 85.8 92.6 92.4 85.4 C87.8 87.2 82.8 88 77.6 87.6 C61.2 86.4 49 72.4 50.2 56 C51.2 42.4 61 31.2 73.6 28.4 C71.2 26.2 68.7 25 66 25 Z"
          fill={`url(#${p}-mb)`}
        />
        <Ellipse cx="44" cy="48" rx="9" ry="5" fill={`url(#${p}-ms)`} transform="rotate(-38 44 48)" />
        {renderSparkle(84, 34, 7.5, '#FEF9C3')}
        {renderSparkle(96, 54, 4.8, '#E0F2FE', 0.85)}
        {renderSparkle(26, 36, 4.5, '#DBEAFE', 0.8)}
        <Circle cx="76" cy="54" r="1.8" fill="#FFFFFF" opacity="0.85" />
        <Circle cx="34" cy="88" r="1.5" fill="#DBEAFE" opacity="0.7" />
      </Svg>
    );
  }

  if (category === 'clear') {
    return (
      <Svg width={size} height={size} viewBox="0 0 120 120">
        <Defs>
          <RadialGradient id={`${p}-sg`} cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor="#FDE047" stopOpacity="0.52" />
            <Stop offset="65%" stopColor="#FB923C" stopOpacity="0.16" />
            <Stop offset="100%" stopColor="#FB923C" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id={`${p}-sb`} cx="36%" cy="32%" r="68%">
            <Stop offset="0%" stopColor="#FFFBEB" />
            <Stop offset="34%" stopColor="#FDE047" />
            <Stop offset="75%" stopColor="#F59E0B" />
            <Stop offset="100%" stopColor="#EA580C" />
          </RadialGradient>
          <SvgLinearGradient id={`${p}-ss`} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.8" />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </SvgLinearGradient>
        </Defs>
        <Circle cx="60" cy="60" r="54" fill={`url(#${p}-sg)`} />
        <G stroke="#FDE047" strokeWidth="4.2" strokeLinecap="round" opacity="0.88">
          {SUN_RAYS.map(([x1, y1, x2, y2], i) => (
            <Line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />
          ))}
        </G>
        <Circle cx="60" cy="60" r="30" fill={`url(#${p}-sb)`} />
        <Ellipse cx="51" cy="48" rx="13" ry="8" fill={`url(#${p}-ss)`} transform="rotate(-24 51 48)" />
      </Svg>
    );
  }

  if (category === 'partly_cloudy') {
    return (
      <Svg width={size} height={size} viewBox="0 0 120 120">
        <Defs>
          <RadialGradient id={`${p}-og`} cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor={isDay ? '#FDE047' : '#93C5FD'} stopOpacity={isDay ? '0.55' : '0.45'} />
            <Stop offset="100%" stopColor={isDay ? '#F59E0B' : '#3B82F6'} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id={`${p}-ob`} cx="35%" cy="30%" r="70%">
            <Stop offset="0%" stopColor={isDay ? '#FFFBEB' : '#FFFFFF'} />
            <Stop offset="42%" stopColor={isDay ? '#FACC15' : '#E2E8F0'} />
            <Stop offset="100%" stopColor={isDay ? '#EA580C' : '#94A3B8'} />
          </RadialGradient>
          <SvgLinearGradient id={`${p}-cl`} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor={isDay ? '#FFFFFF' : '#F1F5F9'} />
            <Stop offset="58%" stopColor={isDay ? '#E6F0FA' : '#CBD5E1'} />
            <Stop offset="100%" stopColor={isDay ? '#B8CCE3' : '#94A3B8'} />
          </SvgLinearGradient>
          <SvgLinearGradient id={`${p}-cg`} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </SvgLinearGradient>
        </Defs>
        <Circle cx="76" cy="42" r="36" fill={`url(#${p}-og)`} />
        {isDay ? (
          <Circle cx="76" cy="42" r="22" fill={`url(#${p}-ob)`} />
        ) : (
          <G>
            <Path
              d="M80 20 C67 20 57 30 57 43 C57 56 67 66 80 66 C87 66 93 63 97.5 58 C94.2 59.2 90.8 59.6 87.2 59.2 C76.6 58.2 69 49 70 38.4 C70.8 29.8 77.2 22.8 85.4 21.4 C83.7 20.5 81.9 20 80 20 Z"
              fill={`url(#${p}-ob)`}
            />
            {renderSparkle(98, 28, 5, '#FEF9C3', 0.9)}
            {renderSparkle(52, 24, 3.6, '#E0F2FE', 0.8)}
          </G>
        )}
        <Path
          d="M32 90 H84 C95.5 90 104 81.8 104 71 C104 61 96.4 53 86.5 52.2 C83.4 39.2 71.8 30 58 30 C42.8 30 30.4 41.6 29.2 56.4 C20.4 58.2 14 65.8 14 74.8 C14 83.4 21.8 90 32 90 Z"
          fill={`url(#${p}-cl)`}
        />
        <Ellipse cx="56" cy="47" rx="18" ry="9" fill={`url(#${p}-cg)`} />
      </Svg>
    );
  }

  if (category === 'rain') {
    return (
      <Svg width={size} height={size} viewBox="0 0 120 120">
        <Defs>
          <SvgLinearGradient id={`${p}-rc`} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#F1F5F9" />
            <Stop offset="52%" stopColor="#B8CBE0" />
            <Stop offset="100%" stopColor="#6D86A4" />
          </SvgLinearGradient>
          <SvgLinearGradient id={`${p}-rr`} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.82" />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </SvgLinearGradient>
          <SvgLinearGradient id={`${p}-rd`} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#BAE6FD" />
            <Stop offset="55%" stopColor="#38BDF8" />
            <Stop offset="100%" stopColor="#0284C7" />
          </SvgLinearGradient>
        </Defs>
        <Path
          d="M31 74 H86 C97 74 105 66 105 55.8 C105 46.2 97.6 38.4 88 37.6 C85 25.2 73.8 16.5 60.4 16.5 C45.6 16.5 33.4 27.6 32.2 42 C23.6 43.8 17 51 17 59.6 C17 67.8 23.2 74 31 74 Z"
          fill={`url(#${p}-rc)`}
        />
        <Ellipse cx="58" cy="32" rx="19" ry="8.5" fill={`url(#${p}-rr)`} />
        {renderRaindrop(40, 82, `url(#${p}-rd)`)}
        {renderRaindrop(61, 86, `url(#${p}-rd)`)}
        {renderRaindrop(82, 82, `url(#${p}-rd)`)}
      </Svg>
    );
  }

  return (
    <Svg width={size} height={size} viewBox="0 0 120 120">
      <Defs>
        <SvgLinearGradient id={`${p}-sc`} x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor="#94A3B8" />
          <Stop offset="50%" stopColor="#475569" />
          <Stop offset="100%" stopColor="#1E293B" />
        </SvgLinearGradient>
        <SvgLinearGradient id={`${p}-sr`} x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor="#E2E8F0" stopOpacity="0.65" />
          <Stop offset="100%" stopColor="#E2E8F0" stopOpacity="0" />
        </SvgLinearGradient>
        <SvgLinearGradient id={`${p}-bf`} x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor="#FEF9C3" />
          <Stop offset="45%" stopColor="#FACC15" />
          <Stop offset="100%" stopColor="#EA580C" />
        </SvgLinearGradient>
        <SvgLinearGradient id={`${p}-sd`} x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor="#93C5FD" />
          <Stop offset="100%" stopColor="#2563EB" />
        </SvgLinearGradient>
      </Defs>
      <Path
        d="M31 72 H86 C97 72 105 64 105 53.8 C105 44.2 97.6 36.4 88 35.6 C85 23.2 73.8 14.5 60.4 14.5 C45.6 14.5 33.4 25.6 32.2 40 C23.6 41.8 17 49 17 57.6 C17 65.8 23.2 72 31 72 Z"
        fill={`url(#${p}-sc)`}
      />
      <Ellipse cx="58" cy="30" rx="18" ry="8" fill={`url(#${p}-sr)`} />
      <Path d="M62 64 L49 87 H60 L54 108 L76 80 H64 L71 64 Z" fill={`url(#${p}-bf)`} />
      {renderRaindrop(36, 81, `url(#${p}-sd)`, 0.77)}
      {renderRaindrop(84, 81, `url(#${p}-sd)`, 0.77)}
    </Svg>
  );
}

function GlassCard({ theme, style, contentStyle, radius = 22, children }) {
  return (
    <View
      style={[
        styles.glassOuter,
        { borderRadius: radius, borderColor: theme.glassBorder, backgroundColor: theme.glassFill },
        style,
      ]}
    >
      <BlurView intensity={theme.blurIntensity} tint={theme.blurTint} style={StyleSheet.absoluteFillObject} />
      <View pointerEvents="none" style={[styles.glassTopEdge, { backgroundColor: theme.glassTop }]} />
      <View style={contentStyle}>{children}</View>
    </View>
  );
}

function ActionPill({ label, icon, loading, onPress, theme }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={loading}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [pressed && styles.pressed]}
    >
      <GlassCard theme={theme} radius={999} contentStyle={[styles.rowCenter, styles.pillContent]}>
        {loading ? (
          <ActivityIndicator size="small" color={theme.primary} />
        ) : (
          <Feather name={icon} size={13} color={theme.primary} />
        )}
        <Text style={[styles.pillText, { color: theme.primary }]}>{label}</Text>
      </GlassCard>
    </Pressable>
  );
}

export default function App() {
  const [isDark, setIsDark] = useState(() => !isDaytimeHour(getManilaHour()));
  const [unit, setUnit] = useState('C');
  const [activeId, setActiveId] = useState('jordan');
  const [gpsMatchedId, setGpsMatchedId] = useState(null);
  const [weatherByMunicipality, setWeatherByMunicipality] = useState(createFallbackWeatherMap);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');

  const floatAnim = useRef(new Animated.Value(0)).current;
  const bounceAnim = useRef(new Animated.Value(1)).current;
  const flashAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, { toValue: -7, duration: 2100, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(floatAnim, { toValue: 5, duration: 2100, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [floatAnim]);

  const fetchAllWeather = useCallback(async (isManualRefresh = false) => {
    setIsRefreshing(true);
    if (isManualRefresh) setStatusNotice('');
    try {
      const response = await fetch(OPEN_METEO_URL);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json();
      const entries = Array.isArray(payload) ? payload : [payload];
      if (entries.length < MUNICIPALITIES.length) throw new Error('Incomplete batch response');

      const fallbackMap = createFallbackWeatherMap();
      const nextMap = {};

      MUNICIPALITIES.forEach((m, idx) => {
        const item = entries[idx];
        const current = item?.current || {};
        const hourly = item?.hourly || {};
        const times = Array.isArray(hourly.time) ? hourly.time : [];
        const temps = Array.isArray(hourly.temperature_2m) ? hourly.temperature_2m : [];
        const probs = Array.isArray(hourly.precipitation_probability) ? hourly.precipitation_probability : [];
        const codes = Array.isArray(hourly.weather_code) ? hourly.weather_code : [];
        const isDays = Array.isArray(hourly.is_day) ? hourly.is_day : [];

        const currentPrefix = typeof current.time === 'string' ? current.time.slice(0, 13) : '';
        let curIdx = times.findIndex((t) => t.slice(0, 13) === currentPrefix);
        if (curIdx < 0) curIdx = Math.max(0, times.findIndex((t) => t >= (current.time || '')));

        const fallback = fallbackMap[m.id];
        const currentRainChance = typeof probs[curIdx] === 'number' ? Math.round(probs[curIdx]) : 20;
        const currentIsDay =
          typeof current.is_day === 'number'
            ? current.is_day === 1
            : isDaytimeHour(parseHour24(current.time) ?? getManilaHour());

        const nextFive = [];
        for (let offset = 1; offset <= 5; offset += 1) {
          const i = curIdx + offset;
          if (i < times.length) {
            nextFive.push({
              time: formatHourLabel(times[i]),
              tempC: typeof temps[i] === 'number' ? temps[i] : current.temperature_2m ?? 30,
              rainChance: typeof probs[i] === 'number' ? Math.round(probs[i]) : currentRainChance,
              weatherCode: typeof codes[i] === 'number' ? codes[i] : current.weather_code ?? 2,
              isDay:
                typeof isDays[i] === 'number'
                  ? isDays[i] === 1
                  : isDaytimeHour(parseHour24(times[i]) ?? getManilaHour()),
            });
          }
        }

        nextMap[m.id] = {
          tempC: typeof current.temperature_2m === 'number' ? current.temperature_2m : fallback.tempC,
          feelsLikeC: typeof current.apparent_temperature === 'number' ? current.apparent_temperature : fallback.feelsLikeC,
          humidity: typeof current.relative_humidity_2m === 'number' ? Math.round(current.relative_humidity_2m) : fallback.humidity,
          windKmh: typeof current.wind_speed_10m === 'number' ? Math.round(current.wind_speed_10m) : fallback.windKmh,
          rainChance: currentRainChance,
          weatherCode: typeof current.weather_code === 'number' ? current.weather_code : fallback.weatherCode,
          isDay: currentIsDay,
          hourly: nextFive.length === 5 ? nextFive : fallback.hourly,
        };
      });

      setWeatherByMunicipality(nextMap);
      setStatusNotice('');
    } catch (_err) {
      setStatusNotice('Offline mode · Showing saved Guimaras forecast');
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAllWeather(false);
  }, [fetchAllWeather]);

  const handleLocate = useCallback(async () => {
    if (isLocating) return;
    setIsLocating(true);
    setStatusNotice('');
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setStatusNotice('Location access denied · Select a town below');
        return;
      }

      let position = null;
      try {
        position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      } catch (_posErr) {
        position = await Location.getLastKnownPositionAsync();
      }

      if (!position?.coords) {
        setStatusNotice('Could not read GPS · Showing current town');
        return;
      }

      const { latitude, longitude } = position.coords;
      const nearest = MUNICIPALITIES.reduce(
        (best, m) => {
          const dist = haversineKm(latitude, longitude, m.lat, m.lon);
          return dist < best.dist ? { m, dist } : best;
        },
        { m: MUNICIPALITIES[0], dist: Infinity }
      ).m;

      setActiveId(nearest.id);
      setGpsMatchedId(nearest.id);
      setStatusNotice(`Nearest town · ${nearest.name}`);
    } catch (_err) {
      setStatusNotice('Location unavailable · Select a town below');
    } finally {
      setIsLocating(false);
    }
  }, [isLocating]);

  const activeMunicipality = useMemo(
    () => MUNICIPALITIES.find((m) => m.id === activeId) || MUNICIPALITIES[1],
    [activeId]
  );
  const otherMunicipalities = useMemo(
    () => MUNICIPALITIES.filter((m) => m.id !== activeMunicipality.id),
    [activeMunicipality.id]
  );

  const theme = isDark ? THEMES.dark : THEMES.light;
  const activeWeather = weatherByMunicipality[activeMunicipality.id];
  const activeCondition = mapWeatherCode(activeWeather.weatherCode);
  const skyColors = (isDark ? SKY_PALETTES.dark : SKY_PALETTES.light)[activeCondition.category] || SKY_PALETTES.dark.partly_cloudy;
  const advisory = getLocalAdvisory(activeMunicipality.id, activeWeather);
  const badgeStyle = theme.badges[advisory.level] || theme.badges.Normal;
  const heatTier = getHeatTier(activeWeather.feelsLikeC);

  const stats = [
    { icon: 'cloud-rain', value: `${activeWeather.rainChance}%`, label: 'Rain' },
    { icon: 'droplet', value: `${activeWeather.humidity}%`, label: 'Humidity' },
    { icon: 'wind', value: `${activeWeather.windKmh} km/h`, label: 'Wind' },
  ];

  const handleHeroTap = useCallback(() => {
    bounceAnim.stopAnimation();
    Animated.sequence([
      Animated.timing(bounceAnim, { toValue: 0.88, duration: 90, useNativeDriver: true }),
      Animated.spring(bounceAnim, { toValue: 1, friction: 4, tension: 140, useNativeDriver: true }),
    ]).start();

    if (activeCondition.category === 'storm') {
      flashAnim.stopAnimation();
      Animated.sequence([
        Animated.timing(flashAnim, { toValue: 0.5, duration: 60, useNativeDriver: true }),
        Animated.timing(flashAnim, { toValue: 0.08, duration: 85, useNativeDriver: true }),
        Animated.timing(flashAnim, { toValue: 0.34, duration: 55, useNativeDriver: true }),
        Animated.timing(flashAnim, { toValue: 0, duration: 210, useNativeDriver: true }),
      ]).start();
    }
  }, [activeCondition.category, bounceAnim, flashAnim]);

  return (
    <View style={styles.flex1}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <LinearGradient
        colors={skyColors}
        start={{ x: 0.15, y: 0 }}
        end={{ x: 0.85, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />
      <SkyBackdrop category={activeCondition.category} isDark={isDark} flashOpacity={flashAnim} />

      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* 1. Top Bar */}
          <View style={[styles.rowBetween, styles.topBar]}>
            <Pressable
              onPress={() => setIsDark((prev) => !prev)}
              accessibilityRole="button"
              accessibilityLabel="Toggle light or dark mode"
              style={({ pressed }) => [pressed && styles.pressed]}
            >
              <GlassCard theme={theme} radius={20} style={styles.iconButton} contentStyle={styles.centerFill}>
                <Feather name={isDark ? 'sun' : 'moon'} size={18} color={theme.primary} />
              </GlassCard>
            </Pressable>

            <View style={styles.headerCenter}>
              <View style={styles.rowCenter}>
                {gpsMatchedId === activeMunicipality.id && (
                  <Feather name="map-pin" size={15} color={theme.accent} style={styles.gpsPinIcon} />
                )}
                <Text
                  style={[styles.headerTitle, { color: theme.primary }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                >
                  {activeMunicipality.name}
                </Text>
              </View>
              <Text style={[styles.headerSubtitle, { color: theme.secondary }]} numberOfLines={1}>
                Guimaras · {activeCondition.label}
              </Text>
            </View>

            <Pressable
              onPress={() => setUnit((prev) => (prev === 'C' ? 'F' : 'C'))}
              accessibilityRole="button"
              accessibilityLabel="Toggle temperature unit"
              style={({ pressed }) => [pressed && styles.pressed]}
            >
              <GlassCard theme={theme} radius={20} style={styles.iconButton} contentStyle={styles.centerFill}>
                <Text style={[styles.unitToggleText, { color: theme.primary }]}>°{unit}</Text>
              </GlassCard>
            </Pressable>
          </View>

          {/* 2. Locate & Refresh Pills */}
          <View style={[styles.rowCenter, styles.actionRow]}>
            <ActionPill label="Locate" icon="navigation" loading={isLocating} onPress={handleLocate} theme={theme} />
            <ActionPill label="Refresh" icon="refresh-cw" loading={isRefreshing} onPress={() => fetchAllWeather(true)} theme={theme} />
          </View>

          {statusNotice ? (
            <Text style={[styles.statusNotice, { color: theme.secondary }]}>{statusNotice}</Text>
          ) : null}

          {/* 3. Animated 3D Hero Weather Graphic & Temperature */}
          <View style={styles.heroSection}>
            <Pressable onPress={handleHeroTap} accessibilityRole="button" accessibilityLabel="Weather illustration">
              <Animated.View style={{ transform: [{ translateY: floatAnim }, { scale: bounceAnim }] }}>
                <GlossyWeatherSvg category={activeCondition.category} isDay={activeWeather.isDay} size={142} />
              </Animated.View>
            </Pressable>

            <Text style={[styles.heroTemp, { color: theme.primary }]}>
              {formatTemp(activeWeather.tempC, unit)}°
            </Text>

            <GlassCard theme={theme} radius={999} style={styles.feelsLikeBadge} contentStyle={[styles.rowCenter, styles.pillContent]}>
              <Feather name="thermometer" size={13} color={theme.accent} />
              <Text style={[styles.feelsLikeText, { color: theme.primary }]}>
                Feels like {formatTemp(activeWeather.feelsLikeC, unit)}° · {heatTier}
              </Text>
            </GlassCard>
          </View>

          {/* 4. 3-Column Frosted Glass Stats Card */}
          <GlassCard theme={theme} radius={22} style={styles.sectionCard} contentStyle={[styles.rowCenter, styles.statsRow]}>
            {stats.map((s, idx) => (
              <React.Fragment key={s.label}>
                {idx > 0 && <View style={[styles.statDivider, { backgroundColor: theme.divider }]} />}
                <View style={styles.statCol}>
                  <Feather name={s.icon} size={17} color={theme.accent} />
                  <Text style={[styles.statValue, { color: theme.primary }]}>{s.value}</Text>
                  <Text style={[styles.statLabel, { color: theme.muted }]}>{s.label}</Text>
                </View>
              </React.Fragment>
            ))}
          </GlassCard>

          {/* 5. Compact Advisory Card */}
          <GlassCard theme={theme} radius={22} style={styles.sectionCard} contentStyle={styles.advisoryContent}>
            <View style={[styles.rowBetween, styles.advisoryHeader]}>
              <View style={[styles.rowCenter, styles.advisoryTitleRow]}>
                <Feather name="compass" size={14} color={theme.accent} />
                <Text style={[styles.advisoryTitle, { color: theme.primary }]}>Advisory</Text>
              </View>
              <View
                style={[
                  styles.advisoryBadge,
                  { backgroundColor: badgeStyle.bg, borderColor: badgeStyle.border },
                ]}
              >
                <Text style={[styles.advisoryBadgeText, { color: badgeStyle.text }]}>
                  {advisory.level}
                </Text>
              </View>
            </View>
            <Text style={[styles.advisoryText, { color: theme.secondary }]}>{advisory.summary}</Text>
            <View style={[styles.advisoryDivider, { backgroundColor: theme.divider }]} />
            <View style={styles.advisoryRows}>
              {advisory.items.map((item) => (
                <View key={item.label} style={styles.advisoryItemRow}>
                  <Feather name={item.icon} size={13} color={theme.accent} style={styles.advisoryItemIcon} />
                  <Text style={[styles.advisoryItemLabel, { color: theme.primary }]}>{item.label}</Text>
                  <Text style={[styles.advisoryItemValue, { color: theme.secondary }]}>{item.value}</Text>
                </View>
              ))}
            </View>
          </GlassCard>

          {/* 6. Around Guimaras 2x2 Grid */}
          <View style={styles.sectionBlock}>
            <View style={[styles.rowBetween, styles.sectionHeaderRow]}>
              <Text style={[styles.sectionHeading, { color: theme.primary }]}>Around Guimaras</Text>
              <Text style={[styles.sectionMeta, { color: theme.muted }]}>Tap to view</Text>
            </View>

            <View style={styles.gridContainer}>
              {otherMunicipalities.map((m) => {
                const w = weatherByMunicipality[m.id];
                const cond = mapWeatherCode(w.weatherCode);
                return (
                  <Pressable
                    key={m.id}
                    onPress={() => {
                      setActiveId(m.id);
                      setStatusNotice('');
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Switch to ${m.name}`}
                    style={({ pressed }) => [styles.gridItem, pressed && styles.pressed]}
                  >
                    <GlassCard theme={theme} radius={20} contentStyle={styles.gridCardContent}>
                      <View style={[styles.rowBetween, styles.gridCardTop]}>
                        <View style={styles.gridNameWrap}>
                          <Text
                            style={[styles.gridTownName, { color: theme.primary }]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.82}
                          >
                            {m.name}
                          </Text>
                        </View>
                        {gpsMatchedId === m.id && <Feather name="map-pin" size={12} color={theme.accent} />}
                      </View>

                      <View style={styles.gridCardBottom}>
                        <View>
                          <Text style={[styles.gridTemp, { color: theme.primary }]}>
                            {formatTemp(w.tempC, unit)}°
                          </Text>
                          <Text style={[styles.gridCondition, { color: theme.secondary }]} numberOfLines={1}>
                            {cond.shortLabel}
                          </Text>
                        </View>
                        <GlossyWeatherSvg category={cond.category} isDay={w.isDay} size={42} />
                      </View>
                    </GlassCard>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* 7. Hourly 5-Card Forecast Strip */}
          <View style={styles.sectionBlock}>
            <View style={[styles.rowBetween, styles.sectionHeaderRow]}>
              <Text style={[styles.sectionHeading, { color: theme.primary }]}>Hourly</Text>
              <Text style={[styles.sectionMeta, { color: theme.muted }]}>Today</Text>
            </View>

            <View style={styles.hourlyRow}>
              {activeWeather.hourly.slice(0, 5).map((slot, index) => {
                const slotCond = mapWeatherCode(slot.weatherCode);
                return (
                  <GlassCard
                    key={`${slot.time}-${index}`}
                    theme={theme}
                    radius={18}
                    style={styles.flex1}
                    contentStyle={styles.hourlyCardContent}
                  >
                    <Text
                      style={[styles.hourlyTime, { color: theme.secondary }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.8}
                    >
                      {slot.time}
                    </Text>
                    <GlossyWeatherSvg category={slotCond.category} isDay={slot.isDay} size={32} />
                    <Text style={[styles.hourlyTemp, { color: theme.primary }]}>
                      {formatTemp(slot.tempC, unit)}°
                    </Text>
                    <View style={[styles.rowCenter, styles.hourlyRainRow]}>
                      <Feather name="droplet" size={9} color={theme.accent} />
                      <Text style={[styles.hourlyRain, { color: theme.muted }]}>{slot.rainChance}%</Text>
                    </View>
                  </GlassCard>
                );
              })}
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  rowCenter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  safeArea: {
    flex: 1,
    paddingTop: Platform.OS === 'android' ? RNStatusBar.currentHeight || 0 : 0,
  },
  scrollContent: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 32 },
  glassOuter: { overflow: 'hidden', borderWidth: 1 },
  glassTopEdge: { position: 'absolute', top: 0, left: 12, right: 12, height: 1, opacity: 0.7 },
  pressed: { opacity: 0.82, transform: [{ scale: 0.98 }] },
  topBar: { marginBottom: 14 },
  iconButton: { width: 40, height: 40 },
  unitToggleText: { fontSize: 14, fontWeight: '700', letterSpacing: 0.2 },
  headerCenter: { flex: 1, alignItems: 'center', paddingHorizontal: 10 },
  gpsPinIcon: { marginRight: 5 },
  headerTitle: { fontSize: 20, fontWeight: '700', letterSpacing: -0.3 },
  headerSubtitle: { fontSize: 12.5, fontWeight: '500', marginTop: 2, letterSpacing: 0.1 },
  actionRow: { gap: 10, marginBottom: 6 },
  pillContent: { gap: 6, paddingHorizontal: 14, paddingVertical: 7 },
  pillText: { fontSize: 12.5, fontWeight: '600', letterSpacing: 0.15 },
  statusNotice: { textAlign: 'center', fontSize: 11.5, fontWeight: '500', marginTop: 4, marginBottom: 2 },
  heroSection: { alignItems: 'center', marginTop: 6, marginBottom: 18 },
  heroTemp: { fontSize: 72, fontWeight: '200', letterSpacing: -3, lineHeight: 78, marginTop: -4, marginLeft: 14 },
  feelsLikeBadge: { marginTop: 8 },
  feelsLikeText: { fontSize: 12.5, fontWeight: '600', letterSpacing: 0.1 },
  sectionCard: { marginBottom: 12 },
  statsRow: { paddingVertical: 14, paddingHorizontal: 8 },
  statCol: { flex: 1, alignItems: 'center', gap: 4 },
  statDivider: { width: 1, height: 36 },
  statValue: { fontSize: 15, fontWeight: '700', marginTop: 2 },
  statLabel: { fontSize: 11.5, fontWeight: '500' },
  advisoryContent: { paddingHorizontal: 15, paddingVertical: 12 },
  advisoryHeader: { marginBottom: 6 },
  advisoryTitleRow: { gap: 6 },
  advisoryTitle: { fontSize: 13, fontWeight: '700', letterSpacing: 0.2 },
  advisoryBadge: { paddingHorizontal: 8, paddingVertical: 2.5, borderRadius: 999, borderWidth: 1 },
  advisoryBadgeText: { fontSize: 10.5, fontWeight: '700', letterSpacing: 0.3 },
  advisoryText: { fontSize: 12.5, lineHeight: 17.5, fontWeight: '400' },
  advisoryDivider: { height: 1, marginVertical: 9 },
  advisoryRows: { gap: 6 },
  advisoryItemRow: { flexDirection: 'row', alignItems: 'flex-start' },
  advisoryItemIcon: { marginTop: 2, marginRight: 7 },
  advisoryItemLabel: { width: 64, fontSize: 12, fontWeight: '700', lineHeight: 16.5 },
  advisoryItemValue: { flex: 1, fontSize: 12, lineHeight: 16.5, fontWeight: '400' },
  sectionBlock: { marginTop: 6, marginBottom: 10 },
  sectionHeaderRow: { alignItems: 'baseline', marginBottom: 10, paddingHorizontal: 2 },
  sectionHeading: { fontSize: 15.5, fontWeight: '700', letterSpacing: -0.2 },
  sectionMeta: { fontSize: 12, fontWeight: '500' },
  gridContainer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  gridItem: { width: '48.6%' },
  gridCardContent: { paddingHorizontal: 13, paddingVertical: 12 },
  gridCardTop: { marginBottom: 8 },
  gridNameWrap: { flex: 1, paddingRight: 4 },
  gridTownName: { fontSize: 14, fontWeight: '700', letterSpacing: -0.2 },
  gridCardBottom: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  gridTemp: { fontSize: 26, fontWeight: '300', letterSpacing: -1, lineHeight: 30 },
  gridCondition: { fontSize: 11.5, fontWeight: '500', marginTop: 2 },
  hourlyRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 7 },
  hourlyCardContent: { alignItems: 'center', paddingVertical: 11, paddingHorizontal: 4, gap: 5 },
  hourlyTime: { fontSize: 11, fontWeight: '600' },
  hourlyTemp: { fontSize: 15, fontWeight: '700' },
  hourlyRainRow: { gap: 2 },
  hourlyRain: { fontSize: 10.5, fontWeight: '500' },
});
