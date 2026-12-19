import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Animated,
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

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

const MUNICIPALITIES = [
  { id: 'buenavista', name: 'Buenavista', lat: 10.7011, lon: 122.6275 },
  { id: 'jordan', name: 'Jordan', lat: 10.6153, lon: 122.5792 },
  { id: 'nueva-valencia', name: 'Nueva Valencia', lat: 10.528, lon: 122.5385 },
  { id: 'san-lorenzo', name: 'San Lorenzo', lat: 10.5881, lon: 122.7019 },
  { id: 'sibunag', name: 'Sibunag', lat: 10.5008, lon: 122.6504 },
];

const OPEN_METEO_BATCH_URL =
  `https://api.open-meteo.com/v1/forecast` +
  `?latitude=${MUNICIPALITIES.map((m) => m.lat).join(',')}` +
  `&longitude=${MUNICIPALITIES.map((m) => m.lon).join(',')}` +
  `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m` +
  `&hourly=temperature_2m,precipitation_probability,weather_code` +
  `&timezone=Asia%2FManila` +
  `&forecast_days=2`;

function mapWeatherCode(code) {
  if (code === 0) return { condition: 'clear', label: 'Clear' };
  if (code === 1) return { condition: 'clear', label: 'Mostly Clear' };
  if (code === 2) return { condition: 'partlyCloudy', label: 'Partly Cloudy' };
  if (code === 3) return { condition: 'partlyCloudy', label: 'Cloudy' };
  if (code === 45 || code === 48) return { condition: 'partlyCloudy', label: 'Misty' };
  if ([51, 53, 56, 61, 80].includes(code)) return { condition: 'rain', label: 'Light Rain' };
  if ([55, 57, 63, 66, 81].includes(code)) return { condition: 'rain', label: 'Rain' };
  if ([65, 67, 82].includes(code)) return { condition: 'rain', label: 'Heavy Rain' };
  if (code === 95) return { condition: 'storm', label: 'Thunderstorm' };
  if (code === 96 || code === 99) return { condition: 'storm', label: 'Severe Storm' };
  return { condition: 'partlyCloudy', label: 'Partly Cloudy' };
}

function defaultRainChanceForCode(code) {
  const { condition } = mapWeatherCode(code);
  if (condition === 'storm') return 85;
  if (condition === 'rain') return 70;
  if (condition === 'partlyCloudy') return 25;
  return 10;
}

function formatHourLabel(hour24) {
  const h = ((hour24 % 24) + 24) % 24;
  if (h === 0) return '12 AM';
  if (h === 12) return '12 PM';
  return h < 12 ? `${h} AM` : `${h - 12} PM`;
}

function formatIsoHourLabel(isoString) {
  if (!isoString || isoString.length < 13) return '--';
  const hour = parseInt(isoString.slice(11, 13), 10);
  if (Number.isNaN(hour)) return '--';
  return formatHourLabel(hour);
}

function getManilaHourNow() {
  const now = new Date();
  const utcHours = now.getUTCHours();
  return (utcHours + 8) % 24;
}

function buildFallbackWeather() {
  const baseHour = getManilaHourNow();
  const presets = {
    buenavista: {
      tempC: 27,
      feelsLikeC: 31,
      humidity: 82,
      windKmh: 23,
      rainChance: 72,
      weatherCode: 61,
      hourlyCodes: [61, 63, 80, 2, 2],
      hourlyDeltas: [0, -1, -1, 0, 1],
      hourlyRain: [70, 75, 55, 30, 20],
    },
    jordan: {
      tempC: 30,
      feelsLikeC: 34,
      humidity: 74,
      windKmh: 16,
      rainChance: 25,
      weatherCode: 2,
      hourlyCodes: [2, 2, 1, 2, 80],
      hourlyDeltas: [1, 1, 0, -1, -2],
      hourlyRain: [20, 25, 15, 30, 50],
    },
    'nueva-valencia': {
      tempC: 31,
      feelsLikeC: 36,
      humidity: 68,
      windKmh: 14,
      rainChance: 10,
      weatherCode: 0,
      hourlyCodes: [0, 1, 1, 2, 2],
      hourlyDeltas: [1, 1, 0, -1, -2],
      hourlyRain: [10, 10, 15, 20, 20],
    },
    'san-lorenzo': {
      tempC: 29,
      feelsLikeC: 33,
      humidity: 76,
      windKmh: 19,
      rainChance: 30,
      weatherCode: 2,
      hourlyCodes: [2, 3, 80, 2, 1],
      hourlyDeltas: [0, 0, -1, -1, -2],
      hourlyRain: [30, 40, 55, 25, 15],
    },
    sibunag: {
      tempC: 26,
      feelsLikeC: 30,
      humidity: 88,
      windKmh: 26,
      rainChance: 85,
      weatherCode: 95,
      hourlyCodes: [95, 63, 61, 3, 2],
      hourlyDeltas: [0, 0, 1, 1, 2],
      hourlyRain: [85, 75, 60, 35, 20],
    },
  };

  const result = {};
  MUNICIPALITIES.forEach((m) => {
    const p = presets[m.id];
    const mapped = mapWeatherCode(p.weatherCode);
    result[m.id] = {
      tempC: p.tempC,
      feelsLikeC: p.feelsLikeC,
      humidity: p.humidity,
      windKmh: p.windKmh,
      rainChance: p.rainChance,
      weatherCode: p.weatherCode,
      condition: mapped.condition,
      conditionLabel: mapped.label,
      hourly: p.hourlyCodes.map((code, idx) => ({
        timeLabel: formatHourLabel(baseHour + idx + 1),
        tempC: p.tempC + p.hourlyDeltas[idx],
        rainChance: p.hourlyRain[idx],
        weatherCode: code,
        condition: mapWeatherCode(code).condition,
      })),
    };
  });
  return result;
}

function parseBatchResponse(payload) {
  const entries = Array.isArray(payload) ? payload : [payload];
  const fallback = buildFallbackWeather();
  const parsed = {};

  MUNICIPALITIES.forEach((m, index) => {
    const item = entries[index];
    if (!item || !item.current) {
      parsed[m.id] = fallback[m.id];
      return;
    }

    const current = item.current;
    const hourly = item.hourly || {};
    const times = Array.isArray(hourly.time) ? hourly.time : [];
    const temps = Array.isArray(hourly.temperature_2m) ? hourly.temperature_2m : [];
    const probs = Array.isArray(hourly.precipitation_probability)
      ? hourly.precipitation_probability
      : [];
    const codes = Array.isArray(hourly.weather_code) ? hourly.weather_code : [];

    const currentHourPrefix = current.time ? `${current.time.slice(0, 13)}:00` : '';
    let currentIdx = times.findIndex((t) => t >= currentHourPrefix);
    if (currentIdx < 0) currentIdx = 0;

    const weatherCode =
      typeof current.weather_code === 'number' ? current.weather_code : 2;
    const mapped = mapWeatherCode(weatherCode);

    const rainChanceRaw = probs[currentIdx];
    const rainChance =
      typeof rainChanceRaw === 'number'
        ? Math.round(rainChanceRaw)
        : defaultRainChanceForCode(weatherCode);

    const nextHourly = [];
    for (let offset = 1; offset <= 5; offset += 1) {
      const idx = currentIdx + offset;
      if (idx < times.length) {
        const hCode = typeof codes[idx] === 'number' ? codes[idx] : weatherCode;
        const hRain =
          typeof probs[idx] === 'number'
            ? Math.round(probs[idx])
            : defaultRainChanceForCode(hCode);
        nextHourly.push({
          timeLabel: formatIsoHourLabel(times[idx]),
          tempC:
            typeof temps[idx] === 'number'
              ? Math.round(temps[idx])
              : Math.round(current.temperature_2m ?? 29),
          rainChance: hRain,
          weatherCode: hCode,
          condition: mapWeatherCode(hCode).condition,
        });
      }
    }

    parsed[m.id] = {
      tempC: Math.round(current.temperature_2m ?? fallback[m.id].tempC),
      feelsLikeC: Math.round(
        current.apparent_temperature ?? current.temperature_2m ?? fallback[m.id].feelsLikeC
      ),
      humidity: Math.round(current.relative_humidity_2m ?? fallback[m.id].humidity),
      windKmh: Math.round(current.wind_speed_10m ?? fallback[m.id].windKmh),
      rainChance,
      weatherCode,
      condition: mapped.condition,
      conditionLabel: mapped.label,
      hourly: nextHourly.length === 5 ? nextHourly : fallback[m.id].hourly,
    };
  });

  return parsed;
}

function formatTemp(tempC, unit) {
  if (unit === 'F') {
    return Math.round((tempC * 9) / 5 + 32);
  }
  return Math.round(tempC);
}

function getHeatTier(feelsLikeC) {
  if (feelsLikeC >= 37) return 'Extreme Heat';
  if (feelsLikeC >= 32) return 'Hot';
  if (feelsLikeC >= 28) return 'Warm';
  if (feelsLikeC >= 24) return 'Comfortable';
  return 'Cool';
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getLocalAdvisory(municipality, weather) {
  const { id, name } = municipality;
  const { condition, windKmh, feelsLikeC, rainChance } = weather;
  const isJordan = id === 'jordan';
  const isBuenavista = id === 'buenavista';

  if (condition === 'storm') {
    if (isJordan) {
      return {
        icon: 'zap',
        title: 'Wharf & Storm Caution',
        body: 'Thunderstorm near Jordan Wharf. Delay Iloilo ferry crossings and stay indoors until lightning clears.',
      };
    }
    if (isBuenavista) {
      return {
        icon: 'zap',
        title: 'Wharf & Storm Caution',
        body: "Storm cells over Buenavista. Hold boat trips at McArthur's Wharf and keep clear of open shorelines.",
      };
    }
    return {
      icon: 'zap',
      title: 'Storm Shelter',
      body: `Active thunderstorm in ${name}. Pause coastal travel and stay indoors until the squall passes.`,
    };
  }

  if (windKmh >= 22) {
    if (isJordan) {
      return {
        icon: 'wind',
        title: 'Jordan Wharf Winds',
        body: 'Gusty crosswinds at Jordan Wharf. Expect choppy waters on Iloilo–Guimaras pumpboat and RORO trips.',
      };
    }
    if (isBuenavista) {
      return {
        icon: 'wind',
        title: 'Buenavista Wharf Winds',
        body: 'Brisk winds off Buenavista Wharf. Check Coast Guard notices before boarding motorbancas.',
      };
    }
    return {
      icon: 'wind',
      title: 'Coastal Wind Caution',
      body: `Strong breeze across ${name}. Small boats and open beaches may see rough surf today.`,
    };
  }

  if (condition === 'rain' || rainChance >= 60) {
    if (isJordan || isBuenavista) {
      return {
        icon: 'umbrella',
        title: 'Rain & Wharf Travel',
        body: `Wet conditions around ${name}. Pack a rain jacket and allow extra time at the wharf.`,
      };
    }
    return {
      icon: 'umbrella',
      title: 'Rain Gear',
      body: `Showers likely across ${name}. Bring a light raincoat or umbrella and watch for slick roads.`,
    };
  }

  if (feelsLikeC >= 33) {
    return {
      icon: 'sun',
      title: 'Heat & Hydration',
      body: `High heat index in ${name}. Drink water regularly and limit direct sun between 11 AM and 3 PM.`,
    };
  }

  if (isJordan || isBuenavista) {
    return {
      icon: 'anchor',
      title: 'Smooth Crossing',
      body: `Calm winds and clear visibility around ${name} Wharf. Good conditions for ferry and road travel.`,
    };
  }

  return {
    icon: 'compass',
    title: 'Fair Conditions',
    body: `Pleasant tropical skies across ${name}. Great weather for outdoor plans—keep water handy.`,
  };
}

function getSkyPalette(condition, isDark) {
  if (isDark) {
    switch (condition) {
      case 'storm':
        return ['#050812', '#12182D', '#1E2542'];
      case 'rain':
        return ['#091220', '#16273E', '#243C58'];
      case 'clear':
        return ['#060D21', '#10244C', '#1D3E75'];
      case 'partlyCloudy':
      default:
        return ['#0B152A', '#182C4E', '#2A4570'];
    }
  }
  switch (condition) {
    case 'storm':
      return ['#2F3C56', '#4B5B78', '#7888A4'];
    case 'rain':
      return ['#4B6888', '#7391AE', '#A9BFD3'];
    case 'clear':
      return ['#1E7BE5', '#52A8F8', '#9ED5FF'];
    case 'partlyCloudy':
    default:
      return ['#3B84D4', '#72AFE7', '#B8D9F7'];
  }
}

function getThemeTokens(condition, isDark) {
  const isStormLight = !isDark && condition === 'storm';
  const primaryText = isDark || isStormLight ? '#F8FAFC' : '#0F1E36';
  const secondaryText = isDark
    ? 'rgba(226, 236, 250, 0.74)'
    : isStormLight
      ? 'rgba(235, 242, 255, 0.80)'
      : 'rgba(15, 30, 54, 0.68)';
  const mutedText = isDark
    ? 'rgba(203, 218, 240, 0.56)'
    : isStormLight
      ? 'rgba(220, 232, 250, 0.64)'
      : 'rgba(15, 30, 54, 0.52)';
  const glassFill = isDark
    ? 'rgba(14, 24, 44, 0.34)'
    : isStormLight
      ? 'rgba(20, 30, 52, 0.28)'
      : 'rgba(255, 255, 255, 0.34)';
  const glassBorder = isDark
    ? 'rgba(255, 255, 255, 0.16)'
    : isStormLight
      ? 'rgba(255, 255, 255, 0.22)'
      : 'rgba(255, 255, 255, 0.62)';
  const topHighlight = isDark
    ? 'rgba(255, 255, 255, 0.28)'
    : isStormLight
      ? 'rgba(255, 255, 255, 0.34)'
      : 'rgba(255, 255, 255, 0.85)';
  const divider = isDark
    ? 'rgba(255, 255, 255, 0.12)'
    : isStormLight
      ? 'rgba(255, 255, 255, 0.16)'
      : 'rgba(15, 30, 54, 0.10)';
  const accent = isDark
    ? '#7DD3FC'
    : isStormLight
      ? '#BAE6FD'
      : '#0C4A6E';
  const blurTint = isDark || isStormLight ? 'dark' : 'light';
  const statusBarStyle = isDark || isStormLight ? 'light' : 'dark';

  return {
    primaryText,
    secondaryText,
    mutedText,
    glassFill,
    glassBorder,
    topHighlight,
    divider,
    accent,
    blurTint,
    statusBarStyle,
  };
}

function GlassCard({ children, style, contentStyle, theme, intensity = 38, borderRadius = 22 }) {
  return (
    <View
      style={[
        styles.glassOuter,
        {
          borderRadius,
          borderColor: theme.glassBorder,
          backgroundColor: theme.glassFill,
        },
        style,
      ]}
    >
      <BlurView
        intensity={intensity}
        tint={theme.blurTint}
        style={StyleSheet.absoluteFill}
      />
      <View
        pointerEvents="none"
        style={[
          styles.glassTopEdge,
          {
            backgroundColor: theme.topHighlight,
            left: Math.min(borderRadius, 18),
            right: Math.min(borderRadius, 18),
          },
        ]}
      />
      <View style={contentStyle}>{children}</View>
    </View>
  );
}

function AtmosphericSky({ condition, isDark }) {
  return (
    <View pointerEvents="none" style={styles.skyBackdrop}>
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 400 540"
        preserveAspectRatio="xMidYMin slice"
      >
        <Defs>
          <RadialGradient id="sunAura" cx="82%" cy="14%" r="48%">
            <Stop offset="0%" stopColor="#FFF7D6" stopOpacity={isDark ? '0.18' : '0.68'} />
            <Stop offset="45%" stopColor="#FDE68A" stopOpacity={isDark ? '0.07' : '0.26'} />
            <Stop offset="100%" stopColor="#FDE68A" stopOpacity="0" />
          </RadialGradient>
          <SvgLinearGradient id="cloudSoft" x1="0" y1="0" x2="0" y2="1">
            <Stop
              offset="0%"
              stopColor={isDark ? '#7B98C4' : '#FFFFFF'}
              stopOpacity={isDark ? '0.22' : '0.52'}
            />
            <Stop
              offset="100%"
              stopColor={isDark ? '#2D436B' : '#CFE6FF'}
              stopOpacity={isDark ? '0.06' : '0.14'}
            />
          </SvgLinearGradient>
          <SvgLinearGradient id="rainCloudGrad" x1="0" y1="0" x2="0" y2="1">
            <Stop
              offset="0%"
              stopColor={isDark ? '#3F5675' : '#D9E6F2'}
              stopOpacity={isDark ? '0.55' : '0.65'}
            />
            <Stop
              offset="100%"
              stopColor={isDark ? '#152236' : '#7B93AC'}
              stopOpacity={isDark ? '0.28' : '0.32'}
            />
          </SvgLinearGradient>
          <SvgLinearGradient id="stormCloudDark" x1="0" y1="0" x2="0" y2="1">
            <Stop
              offset="0%"
              stopColor={isDark ? '#2C3554' : '#4D5C7A'}
              stopOpacity="0.88"
            />
            <Stop
              offset="65%"
              stopColor={isDark ? '#141A30' : '#323F5C'}
              stopOpacity="0.72"
            />
            <Stop
              offset="100%"
              stopColor={isDark ? '#090D1A' : '#232D45'}
              stopOpacity="0.22"
            />
          </SvgLinearGradient>
          <SvgLinearGradient id="stormCloudBack" x1="0" y1="0" x2="0" y2="1">
            <Stop
              offset="0%"
              stopColor={isDark ? '#3D4870' : '#657696'}
              stopOpacity="0.56"
            />
            <Stop
              offset="100%"
              stopColor={isDark ? '#12182B' : '#354361'}
              stopOpacity="0.16"
            />
          </SvgLinearGradient>
        </Defs>

        {condition === 'clear' && (
          <G>
            {isDark ? (
              <G>
                <Circle cx="332" cy="74" r="90" fill="url(#sunAura)" />
                <Circle cx="38" cy="58" r="1.4" fill="#FFFFFF" opacity="0.78" />
                <Circle cx="86" cy="40" r="1.1" fill="#E0F2FE" opacity="0.62" />
                <Circle cx="128" cy="84" r="1.6" fill="#FFFFFF" opacity="0.75" />
                <Circle cx="174" cy="48" r="1.0" fill="#BAE6FD" opacity="0.55" />
                <Circle cx="226" cy="72" r="1.5" fill="#FFFFFF" opacity="0.82" />
                <Circle cx="268" cy="36" r="1.2" fill="#E0F2FE" opacity="0.66" />
                <Circle cx="312" cy="96" r="1.1" fill="#FFFFFF" opacity="0.5" />
                <Circle cx="364" cy="52" r="1.5" fill="#FFFFFF" opacity="0.72" />
                <Circle cx="62" cy="146" r="1.2" fill="#BAE6FD" opacity="0.52" />
                <Circle cx="152" cy="158" r="1.0" fill="#FFFFFF" opacity="0.44" />
                <Circle cx="292" cy="148" r="1.3" fill="#FFFFFF" opacity="0.58" />
                <Circle cx="352" cy="176" r="1.1" fill="#E0F2FE" opacity="0.46" />
                <Ellipse cx="96" cy="242" rx="118" ry="30" fill="url(#cloudSoft)" />
                <Ellipse cx="318" cy="316" rx="108" ry="26" fill="url(#cloudSoft)" />
              </G>
            ) : (
              <G>
                <Circle cx="328" cy="76" r="165" fill="url(#sunAura)" />
                <Path
                  d="M-30 220 Q40 185 110 202 Q160 170 226 196 Q275 186 308 220 Z"
                  fill="url(#cloudSoft)"
                />
                <Path
                  d="M165 322 Q225 292 288 308 Q340 282 420 310 L420 340 L165 340 Z"
                  fill="url(#cloudSoft)"
                />
              </G>
            )}
          </G>
        )}

        {condition === 'partlyCloudy' && (
          <G>
            <Circle cx="324" cy="84" r="142" fill="url(#sunAura)" />
            {isDark && (
              <G>
                <Circle cx="46" cy="48" r="1.3" fill="#FFFFFF" opacity="0.65" />
                <Circle cx="118" cy="64" r="1.1" fill="#E0F2FE" opacity="0.52" />
                <Circle cx="212" cy="42" r="1.4" fill="#FFFFFF" opacity="0.6" />
                <Circle cx="288" cy="56" r="1.1" fill="#BAE6FD" opacity="0.48" />
                <Circle cx="358" cy="40" r="1.3" fill="#FFFFFF" opacity="0.55" />
              </G>
            )}
            <Path
              d="M-36 168 Q22 118 92 132 Q142 96 206 126 Q256 122 276 168 Z"
              fill="url(#cloudSoft)"
            />
            <Path
              d="M144 268 Q206 218 278 232 Q334 198 424 234 L424 278 L144 278 Z"
              fill="url(#cloudSoft)"
            />
            <Ellipse cx="72" cy="368" rx="134" ry="38" fill="url(#cloudSoft)" />
          </G>
        )}

        {condition === 'rain' && (
          <G>
            <Path
              d="M-30 144 Q28 74 108 92 Q166 46 246 82 Q314 58 428 106 L428 164 L-30 164 Z"
              fill="url(#rainCloudGrad)"
            />
            <Path
              d="M-40 236 Q48 176 138 196 Q204 152 288 188 Q354 170 434 218 L434 262 L-40 262 Z"
              fill="url(#rainCloudGrad)"
            />
            <G
              stroke={isDark ? '#93C5FD' : '#E0F2FE'}
              strokeWidth="1.4"
              strokeLinecap="round"
              opacity={isDark ? '0.32' : '0.48'}
            >
              <Line x1="56" y1="186" x2="42" y2="236" />
              <Line x1="112" y1="210" x2="96" y2="268" />
              <Line x1="168" y1="176" x2="154" y2="226" />
              <Line x1="226" y1="220" x2="210" y2="282" />
              <Line x1="286" y1="194" x2="270" y2="248" />
              <Line x1="348" y1="212" x2="334" y2="266" />
              <Line x1="84" y1="304" x2="68" y2="358" />
              <Line x1="196" y1="322" x2="180" y2="378" />
              <Line x1="316" y1="310" x2="300" y2="366" />
            </G>
          </G>
        )}

        {condition === 'storm' && (
          <G>
            <Path
              d="M-40 132 Q36 52 126 76 Q192 28 278 68 Q348 44 440 94 L440 166 L-40 166 Z"
              fill="url(#stormCloudBack)"
            />
            <Path
              d="M-46 218 Q30 132 122 152 Q188 94 276 136 Q344 114 442 174 L442 252 L-46 252 Z"
              fill="url(#stormCloudDark)"
            />
            <Path
              d="M-24 298 Q70 248 166 266 Q244 232 336 264 Q388 258 430 296 L430 330 L-24 330 Z"
              fill="url(#stormCloudDark)"
              opacity="0.65"
            />
            <Path
              d="M286 172 L268 222 L286 222 L262 278"
              stroke="#E0E7FF"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
              opacity="0.18"
            />
            <Path
              d="M286 172 L268 222 L286 222 L262 278"
              stroke="#FDE68A"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
              opacity="0.58"
            />
            <Path
              d="M94 198 L82 232 L94 232 L78 268"
              stroke="#BAE6FD"
              strokeWidth="1.3"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
              opacity="0.34"
            />
            <G
              stroke="#BFDBFE"
              strokeWidth="1.5"
              strokeLinecap="round"
              opacity="0.34"
            >
              <Line x1="44" y1="224" x2="26" y2="286" />
              <Line x1="126" y1="238" x2="108" y2="304" />
              <Line x1="186" y1="214" x2="168" y2="278" />
              <Line x1="244" y1="252" x2="226" y2="318" />
              <Line x1="334" y1="224" x2="316" y2="290" />
              <Line x1="378" y1="262" x2="360" y2="324" />
              <Line x1="92" y1="332" x2="74" y2="394" />
              <Line x1="274" y1="336" x2="256" y2="398" />
            </G>
          </G>
        )}
      </Svg>
    </View>
  );
}

function HeroWeatherGraphic({ condition, size = 152 }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const sunSphereId = `sunSphere_${uid}`;
  const sunHaloId = `sunHalo_${uid}`;
  const cloudGlossId = `cloudGloss_${uid}`;
  const rainCloudGlossId = `rainCloudGloss_${uid}`;
  const stormCloudGlossId = `stormCloudGloss_${uid}`;
  const dropGradId = `dropGrad_${uid}`;
  const boltGradId = `boltGrad_${uid}`;

  return (
    <Svg width={size} height={size} viewBox="0 0 160 160">
      <Defs>
        <RadialGradient id={sunSphereId} cx="38%" cy="32%" r="65%">
          <Stop offset="0%" stopColor="#FFFBEB" />
          <Stop offset="28%" stopColor="#FDE047" />
          <Stop offset="72%" stopColor="#F59E0B" />
          <Stop offset="100%" stopColor="#D97706" />
        </RadialGradient>
        <RadialGradient id={sunHaloId} cx="50%" cy="50%" r="50%">
          <Stop offset="0%" stopColor="#FDE047" stopOpacity="0.45" />
          <Stop offset="65%" stopColor="#F59E0B" stopOpacity="0.12" />
          <Stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
        </RadialGradient>
        <SvgLinearGradient id={cloudGlossId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#FFFFFF" />
          <Stop offset="58%" stopColor="#EBF4FF" />
          <Stop offset="100%" stopColor="#B8D4F4" />
        </SvgLinearGradient>
        <SvgLinearGradient id={rainCloudGlossId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#E2EDF8" />
          <Stop offset="52%" stopColor="#9FB8D6" />
          <Stop offset="100%" stopColor="#5C789E" />
        </SvgLinearGradient>
        <SvgLinearGradient id={stormCloudGlossId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#7C8DB2" />
          <Stop offset="45%" stopColor="#3E4C6E" />
          <Stop offset="100%" stopColor="#1D253E" />
        </SvgLinearGradient>
        <SvgLinearGradient id={dropGradId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor="#BAE6FD" />
          <Stop offset="55%" stopColor="#38BDF8" />
          <Stop offset="100%" stopColor="#0284C7" />
        </SvgLinearGradient>
        <SvgLinearGradient id={boltGradId} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0%" stopColor="#FEF08A" />
          <Stop offset="52%" stopColor="#FACC15" />
          <Stop offset="100%" stopColor="#EA580C" />
        </SvgLinearGradient>
      </Defs>

      {condition === 'clear' && (
        <G>
          <Circle cx="80" cy="80" r="68" fill={`url(#${sunHaloId})`} />
          <G stroke="#FDE047" strokeWidth="5.5" strokeLinecap="round" opacity="0.88">
            <Line x1="80" y1="16" x2="80" y2="27" />
            <Line x1="80" y1="133" x2="80" y2="144" />
            <Line x1="16" y1="80" x2="27" y2="80" />
            <Line x1="133" y1="80" x2="144" y2="80" />
            <Line x1="35" y1="35" x2="43" y2="43" />
            <Line x1="117" y1="117" x2="125" y2="125" />
            <Line x1="125" y1="35" x2="117" y2="43" />
            <Line x1="43" y1="117" x2="35" y2="125" />
          </G>
          <Circle cx="80" cy="80" r="40" fill={`url(#${sunSphereId})`} />
          <Ellipse
            cx="68"
            cy="65"
            rx="16"
            ry="10"
            fill="#FFFFFF"
            opacity="0.42"
            transform="rotate(-24 68 65)"
          />
        </G>
      )}

      {condition === 'partlyCloudy' && (
        <G>
          <Circle cx="102" cy="56" r="44" fill={`url(#${sunHaloId})`} />
          <Circle cx="102" cy="56" r="28" fill={`url(#${sunSphereId})`} />
          <Ellipse
            cx="94"
            cy="46"
            rx="10"
            ry="6"
            fill="#FFFFFF"
            opacity="0.44"
            transform="rotate(-22 94 46)"
          />
          <Ellipse cx="78" cy="118" rx="46" ry="8" fill="#0F172A" opacity="0.14" />
          <Path
            d="M44 114 H116 C130 114 140 104 140 91 C140 79 131 70 119 69 C116 53 102 42 85 42 C67 42 52 55 50 72 C37 73 27 83 27 95 C27 106 35 114 44 114 Z"
            fill={`url(#${cloudGlossId})`}
          />
          <Ellipse cx="82" cy="58" rx="22" ry="9" fill="#FFFFFF" opacity="0.65" />
          <Ellipse cx="52" cy="84" rx="14" ry="6" fill="#FFFFFF" opacity="0.48" />
        </G>
      )}

      {condition === 'rain' && (
        <G>
          <Ellipse cx="80" cy="100" rx="48" ry="8" fill="#0F172A" opacity="0.18" />
          <Path
            d="M42 96 H118 C132 96 142 86 142 73 C142 61 133 52 121 51 C118 35 104 24 87 24 C69 24 54 37 52 54 C39 55 28 65 28 77 C28 88 35 96 42 96 Z"
            fill={`url(#${rainCloudGlossId})`}
          />
          <Ellipse cx="84" cy="40" rx="22" ry="8" fill="#FFFFFF" opacity="0.45" />
          <G>
            <Path
              d="M52 108 C52 108 42 123 42 129 C42 134.5 46.5 139 52 139 C57.5 139 62 134.5 62 129 C62 123 52 108 52 108 Z"
              fill={`url(#${dropGradId})`}
            />
            <Ellipse cx="49" cy="126" rx="2.2" ry="4" fill="#FFFFFF" opacity="0.58" />
            <Path
              d="M82 114 C82 114 72 129 72 135 C72 140.5 76.5 145 82 145 C87.5 145 92 140.5 92 135 C92 129 82 114 82 114 Z"
              fill={`url(#${dropGradId})`}
            />
            <Ellipse cx="79" cy="132" rx="2.2" ry="4" fill="#FFFFFF" opacity="0.58" />
            <Path
              d="M112 106 C112 106 102 121 102 127 C102 132.5 106.5 137 112 137 C117.5 137 122 132.5 122 127 C122 121 112 106 112 106 Z"
              fill={`url(#${dropGradId})`}
            />
            <Ellipse cx="109" cy="124" rx="2.2" ry="4" fill="#FFFFFF" opacity="0.58" />
          </G>
        </G>
      )}

      {condition === 'storm' && (
        <G>
          <Ellipse cx="82" cy="96" rx="50" ry="9" fill="#050814" opacity="0.28" />
          <Path
            d="M40 94 H120 C134 94 144 84 144 71 C144 59 135 50 123 49 C120 33 106 22 89 22 C71 22 56 35 54 52 C40 53 28 63 28 75 C28 86 34 94 40 94 Z"
            fill={`url(#${stormCloudGlossId})`}
          />
          <Ellipse cx="86" cy="38" rx="23" ry="7" fill="#C7D2FE" opacity="0.28" />
          <Path
            d="M88 86 L68 118 H84 L74 148 L108 109 H90 L102 86 Z"
            fill="#FDE047"
            opacity="0.26"
          />
          <Path
            d="M87 88 L71 116 H85 L77 144 L104 111 H89 L99 88 Z"
            fill={`url(#${boltGradId})`}
          />
          <G stroke="#7DD3FC" strokeWidth="3.2" strokeLinecap="round" opacity="0.82">
            <Line x1="48" y1="108" x2="41" y2="124" />
            <Line x1="118" y1="108" x2="111" y2="124" />
          </G>
        </G>
      )}
    </Svg>
  );
}

function MiniWeatherGraphic({ condition, size = 30 }) {
  return <HeroWeatherGraphic condition={condition} size={size} />;
}

export default function App() {
  const [weatherById, setWeatherById] = useState(() => buildFallbackWeather());
  const [activeId, setActiveId] = useState('jordan');
  const [locatedId, setLocatedId] = useState(null);
  const [isDark, setIsDark] = useState(true);
  const [unit, setUnit] = useState('C');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');

  const floatAnim = useRef(new Animated.Value(0)).current;
  const bounceAnim = useRef(new Animated.Value(1)).current;
  const flashAnim = useRef(new Animated.Value(0)).current;
  const noticeTimerRef = useRef(null);

  const showNotice = useCallback((message) => {
    if (noticeTimerRef.current) {
      clearTimeout(noticeTimerRef.current);
    }
    setStatusNotice(message);
    noticeTimerRef.current = setTimeout(() => {
      setStatusNotice('');
    }, 3400);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) {
        clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: -7,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(floatAnim, {
          toValue: 5,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [floatAnim]);

  const fetchBatchWeather = useCallback(
    async (manual = false) => {
      setIsRefreshing(true);
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 9000);
        const response = await fetch(OPEN_METEO_BATCH_URL, {
          signal: controller.signal,
        });
        clearTimeout(timeoutId);

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const json = await response.json();
        setWeatherById(parseBatchResponse(json));
        if (manual) {
          showNotice('Updated');
        }
      } catch (_err) {
        if (manual) {
          showNotice('Offline mode · Using cached forecast');
        }
      } finally {
        setIsRefreshing(false);
      }
    },
    [showNotice]
  );

  useEffect(() => {
    fetchBatchWeather(false);
  }, [fetchBatchWeather]);

  const activeMunicipality = useMemo(
    () => MUNICIPALITIES.find((m) => m.id === activeId) || MUNICIPALITIES[1],
    [activeId]
  );

  const otherMunicipalities = useMemo(
    () => MUNICIPALITIES.filter((m) => m.id !== activeId),
    [activeId]
  );

  const activeWeather = weatherById[activeMunicipality.id];
  const skyColors = useMemo(
    () => getSkyPalette(activeWeather.condition, isDark),
    [activeWeather.condition, isDark]
  );
  const theme = useMemo(
    () => getThemeTokens(activeWeather.condition, isDark),
    [activeWeather.condition, isDark]
  );
  const advisory = useMemo(
    () => getLocalAdvisory(activeMunicipality, activeWeather),
    [activeMunicipality, activeWeather]
  );

  const handleHeroTap = useCallback(() => {
    bounceAnim.stopAnimation();
    bounceAnim.setValue(0.9);
    Animated.spring(bounceAnim, {
      toValue: 1,
      friction: 4,
      tension: 160,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();

    if (activeWeather.condition === 'storm') {
      flashAnim.stopAnimation();
      flashAnim.setValue(0);
      Animated.sequence([
        Animated.timing(flashAnim, {
          toValue: 0.34,
          duration: 70,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(flashAnim, {
          toValue: 0.06,
          duration: 85,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(flashAnim, {
          toValue: 0.24,
          duration: 60,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(flashAnim, {
          toValue: 0,
          duration: 240,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]).start();
    }
  }, [activeWeather.condition, bounceAnim, flashAnim]);

  const handleLocate = useCallback(async () => {
    if (isLocating) return;
    setIsLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        showNotice('Location permission denied');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const { latitude, longitude } = pos.coords;

      let nearest = MUNICIPALITIES[0];
      let minDist = Infinity;
      MUNICIPALITIES.forEach((m) => {
        const dist = haversineKm(latitude, longitude, m.lat, m.lon);
        if (dist < minDist) {
          minDist = dist;
          nearest = m;
        }
      });

      setLocatedId(nearest.id);
      setActiveId(nearest.id);
      showNotice(`Nearest: ${nearest.name}`);
    } catch (_err) {
      showNotice('Unable to detect location');
    } finally {
      setIsLocating(false);
    }
  }, [isLocating, showNotice]);

  const androidTopInset =
    Platform.OS === 'android' ? (RNStatusBar.currentHeight || 28) + 4 : 6;

  return (
    <View style={styles.root}>
      <StatusBar style={theme.statusBarStyle} />
      <LinearGradient
        colors={skyColors}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <AtmosphericSky condition={activeWeather.condition} isDark={isDark} />
      <Animated.View
        pointerEvents="none"
        style={[styles.skyFlashOverlay, { opacity: flashAnim }]}
      />

      <SafeAreaView style={[styles.safeArea, { paddingTop: androidTopInset }]}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* 1. Top Bar */}
          <View style={styles.topBar}>
            <Pressable
              onPress={() => setIsDark((prev) => !prev)}
              accessibilityRole="button"
              accessibilityLabel="Toggle light or dark mode"
              style={({ pressed }) => [pressed && styles.pressed]}
            >
              <GlassCard
                theme={theme}
                borderRadius={20}
                intensity={42}
                contentStyle={styles.iconBtnContent}
              >
                <Feather
                  name={isDark ? 'sun' : 'moon'}
                  size={18}
                  color={theme.primaryText}
                />
              </GlassCard>
            </Pressable>

            <View style={styles.headerCenter}>
              <View style={styles.cityTitleRow}>
                {locatedId === activeMunicipality.id && (
                  <Feather
                    name="map-pin"
                    size={15}
                    color={theme.accent}
                    style={styles.pinIcon}
                  />
                )}
                <Text
                  style={[styles.cityTitle, { color: theme.primaryText }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                >
                  {activeMunicipality.name}
                </Text>
              </View>
              <Text style={[styles.citySubtitle, { color: theme.secondaryText }]}>
                Guimaras · {activeWeather.conditionLabel}
              </Text>
            </View>

            <Pressable
              onPress={() => setUnit((prev) => (prev === 'C' ? 'F' : 'C'))}
              accessibilityRole="button"
              accessibilityLabel="Toggle temperature unit"
              style={({ pressed }) => [pressed && styles.pressed]}
            >
              <GlassCard
                theme={theme}
                borderRadius={20}
                intensity={42}
                contentStyle={styles.unitBtnContent}
              >
                <Text style={[styles.unitBtnText, { color: theme.primaryText }]}>
                  °{unit}
                </Text>
              </GlassCard>
            </Pressable>
          </View>

          {/* 2. Compact Locate & Refresh Pills */}
          <View style={styles.actionRow}>
            <Pressable
              onPress={handleLocate}
              disabled={isLocating}
              style={({ pressed }) => [pressed && styles.pressed]}
            >
              <GlassCard
                theme={theme}
                borderRadius={999}
                intensity={38}
                contentStyle={styles.pillContent}
              >
                <Feather name="navigation" size={13} color={theme.accent} />
                <Text style={[styles.pillText, { color: theme.primaryText }]}>
                  {isLocating ? 'Locating...' : 'Locate'}
                </Text>
              </GlassCard>
            </Pressable>

            <Pressable
              onPress={() => fetchBatchWeather(true)}
              disabled={isRefreshing}
              style={({ pressed }) => [pressed && styles.pressed]}
            >
              <GlassCard
                theme={theme}
                borderRadius={999}
                intensity={38}
                contentStyle={styles.pillContent}
              >
                <Feather name="refresh-cw" size={13} color={theme.accent} />
                <Text style={[styles.pillText, { color: theme.primaryText }]}>
                  {isRefreshing ? 'Updating...' : 'Refresh'}
                </Text>
              </GlassCard>
            </Pressable>
          </View>

          {statusNotice ? (
            <Text style={[styles.noticeText, { color: theme.secondaryText }]}>
              {statusNotice}
            </Text>
          ) : null}

          {/* 3. Hero Weather Graphic, Temperature & Feels Like Badge */}
          <View style={styles.heroSection}>
            <Pressable
              onPress={handleHeroTap}
              accessibilityRole="button"
              accessibilityLabel="Animate weather graphic"
            >
              <Animated.View
                style={{
                  transform: [{ translateY: floatAnim }, { scale: bounceAnim }],
                }}
              >
                <HeroWeatherGraphic
                  condition={activeWeather.condition}
                  size={154}
                />
              </Animated.View>
            </Pressable>

            <Text style={[styles.heroTemp, { color: theme.primaryText }]}>
              {formatTemp(activeWeather.tempC, unit)}°
            </Text>

            <GlassCard
              theme={theme}
              borderRadius={999}
              intensity={36}
              contentStyle={styles.feelsBadgeContent}
            >
              <Feather name="thermometer" size={13} color={theme.accent} />
              <Text style={[styles.feelsBadgeText, { color: theme.primaryText }]}>
                Feels like {formatTemp(activeWeather.feelsLikeC, unit)}° ·{' '}
                {getHeatTier(activeWeather.feelsLikeC)}
              </Text>
            </GlassCard>
          </View>

          {/* 4. 3-Column Stats Card */}
          <GlassCard
            theme={theme}
            borderRadius={22}
            intensity={40}
            style={styles.sectionSpacing}
            contentStyle={styles.statsRow}
          >
            <View style={styles.statCol}>
              <Feather name="cloud-rain" size={17} color={theme.accent} />
              <Text style={[styles.statValue, { color: theme.primaryText }]}>
                {activeWeather.rainChance}%
              </Text>
              <Text style={[styles.statLabel, { color: theme.mutedText }]}>
                Rain
              </Text>
            </View>

            <View style={[styles.statDivider, { backgroundColor: theme.divider }]} />

            <View style={styles.statCol}>
              <Feather name="droplet" size={17} color={theme.accent} />
              <Text style={[styles.statValue, { color: theme.primaryText }]}>
                {activeWeather.humidity}%
              </Text>
              <Text style={[styles.statLabel, { color: theme.mutedText }]}>
                Humidity
              </Text>
            </View>

            <View style={[styles.statDivider, { backgroundColor: theme.divider }]} />

            <View style={styles.statCol}>
              <Feather name="wind" size={17} color={theme.accent} />
              <Text style={[styles.statValue, { color: theme.primaryText }]}>
                {activeWeather.windKmh} km/h
              </Text>
              <Text style={[styles.statLabel, { color: theme.mutedText }]}>
                Wind
              </Text>
            </View>
          </GlassCard>

          {/* 5. Compact Advisory Card */}
          <GlassCard
            theme={theme}
            borderRadius={22}
            intensity={40}
            style={styles.sectionSpacing}
            contentStyle={styles.advisoryContent}
          >
            <View style={styles.advisoryHeader}>
              <Feather name={advisory.icon} size={15} color={theme.accent} />
              <Text style={[styles.advisoryLabel, { color: theme.secondaryText }]}>
                Advisory · {advisory.title}
              </Text>
            </View>
            <Text style={[styles.advisoryBody, { color: theme.primaryText }]}>
              {advisory.body}
            </Text>
          </GlassCard>

          {/* 6. Around Guimaras 2x2 Grid */}
          <View style={styles.sectionBlock}>
            <Text style={[styles.sectionTitle, { color: theme.secondaryText }]}>
              Around Guimaras
            </Text>
            <View style={styles.grid}>
              {otherMunicipalities.map((m) => {
                const w = weatherById[m.id];
                return (
                  <Pressable
                    key={m.id}
                    onPress={() => setActiveId(m.id)}
                    style={({ pressed }) => [
                      styles.gridItem,
                      pressed && styles.pressed,
                    ]}
                  >
                    <GlassCard
                      theme={theme}
                      borderRadius={20}
                      intensity={38}
                      contentStyle={styles.gridCardContent}
                    >
                      <View style={styles.gridTopRow}>
                        <Text
                          style={[styles.gridName, { color: theme.primaryText }]}
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          minimumFontScale={0.82}
                        >
                          {m.name}
                        </Text>
                        {locatedId === m.id && (
                          <Feather
                            name="map-pin"
                            size={12}
                            color={theme.accent}
                            style={styles.gridPin}
                          />
                        )}
                      </View>
                      <View style={styles.gridBottomRow}>
                        <View style={styles.gridConditionWrap}>
                          <MiniWeatherGraphic condition={w.condition} size={30} />
                          <Text
                            style={[
                              styles.gridCondition,
                              { color: theme.secondaryText },
                            ]}
                            numberOfLines={1}
                          >
                            {w.conditionLabel}
                          </Text>
                        </View>
                        <Text
                          style={[styles.gridTemp, { color: theme.primaryText }]}
                        >
                          {formatTemp(w.tempC, unit)}°
                        </Text>
                      </View>
                    </GlassCard>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* 7. Hourly 5-Card Forecast Strip */}
          <View style={styles.sectionBlock}>
            <View style={styles.hourlyHeaderRow}>
              <Text style={[styles.sectionTitle, { color: theme.secondaryText }]}>
                Hourly
              </Text>
              <Text style={[styles.todayTag, { color: theme.mutedText }]}>
                Today
              </Text>
            </View>
            <View style={styles.hourlyRow}>
              {activeWeather.hourly.map((slot, idx) => (
                <GlassCard
                  key={`${slot.timeLabel}-${idx}`}
                  theme={theme}
                  borderRadius={18}
                  intensity={36}
                  style={styles.hourlyCard}
                  contentStyle={styles.hourlyCardContent}
                >
                  <Text
                    style={[styles.hourlyTime, { color: theme.secondaryText }]}
                    numberOfLines={1}
                  >
                    {slot.timeLabel}
                  </Text>
                  <MiniWeatherGraphic condition={slot.condition} size={28} />
                  <Text
                    style={[styles.hourlyTemp, { color: theme.primaryText }]}
                  >
                    {formatTemp(slot.tempC, unit)}°
                  </Text>
                  <View style={styles.hourlyRainRow}>
                    <Feather name="droplet" size={10} color={theme.accent} />
                    <Text
                      style={[styles.hourlyRain, { color: theme.mutedText }]}
                    >
                      {slot.rainChance}%
                    </Text>
                  </View>
                </GlassCard>
              ))}
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  skyBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 540,
  },
  skyFlashOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#EBF5FF',
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingBottom: 34,
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.98 }],
  },
  glassOuter: {
    overflow: 'hidden',
    borderWidth: 1,
  },
  glassTopEdge: {
    position: 'absolute',
    top: 0,
    height: 1,
    zIndex: 2,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    marginBottom: 14,
  },
  iconBtnContent: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitBtnContent: {
    width: 44,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitBtnText: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  cityTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinIcon: {
    marginRight: 5,
  },
  cityTitle: {
    fontSize: 21,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  citySubtitle: {
    fontSize: 13,
    fontWeight: '500',
    marginTop: 2,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  pillContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 6,
  },
  pillText: {
    fontSize: 13,
    fontWeight: '600',
  },
  noticeText: {
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '500',
    marginTop: 8,
  },
  heroSection: {
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 20,
  },
  heroTemp: {
    fontSize: 74,
    fontWeight: '200',
    letterSpacing: -3,
    lineHeight: 82,
    marginTop: -4,
    marginLeft: 12,
  },
  feelsBadgeContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 7,
    gap: 6,
  },
  feelsBadgeText: {
    fontSize: 13,
    fontWeight: '600',
  },
  sectionSpacing: {
    marginBottom: 14,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 15,
    paddingHorizontal: 8,
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  statDivider: {
    width: 1,
    height: 34,
  },
  statValue: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 2,
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  advisoryContent: {
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  advisoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 5,
  },
  advisoryLabel: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  advisoryBody: {
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '500',
  },
  sectionBlock: {
    marginTop: 6,
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 10,
    marginLeft: 4,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  gridItem: {
    width: '48.5%',
  },
  gridCardContent: {
    paddingHorizontal: 13,
    paddingVertical: 12,
    minHeight: 86,
    justifyContent: 'space-between',
  },
  gridTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  gridName: {
    fontSize: 14.5,
    fontWeight: '700',
    flexShrink: 1,
  },
  gridPin: {
    marginLeft: 4,
  },
  gridBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  gridConditionWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flex: 1,
    paddingRight: 4,
  },
  gridCondition: {
    fontSize: 11.5,
    fontWeight: '500',
    flexShrink: 1,
  },
  gridTemp: {
    fontSize: 22,
    fontWeight: '600',
    letterSpacing: -0.5,
  },
  hourlyHeaderRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginRight: 4,
  },
  todayTag: {
    fontSize: 12,
    fontWeight: '600',
  },
  hourlyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 7,
  },
  hourlyCard: {
    flex: 1,
  },
  hourlyCardContent: {
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 4,
    gap: 6,
  },
  hourlyTime: {
    fontSize: 11,
    fontWeight: '600',
  },
  hourlyTemp: {
    fontSize: 15,
    fontWeight: '700',
  },
  hourlyRainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  hourlyRain: {
    fontSize: 10.5,
    fontWeight: '600',
  },
});
