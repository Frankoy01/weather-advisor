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

const OPEN_METEO_URL = (() => {
  const lats = MUNICIPALITIES.map((m) => m.lat.toFixed(4)).join(',');
  const lons = MUNICIPALITIES.map((m) => m.lon.toFixed(4)).join(',');
  return (
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${lats}` +
    `&longitude=${lons}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code` +
    `&hourly=temperature_2m,precipitation_probability,weather_code` +
    `&timezone=Asia%2FManila` +
    `&forecast_days=2`
  );
})();

function mapWeatherCode(code) {
  if (code === 0 || code === 1) {
    return {
      category: 'clear',
      label: code === 0 ? 'Clear' : 'Mostly Clear',
      shortLabel: 'Clear',
    };
  }
  if (code === 2 || code === 3 || code === 45 || code === 48) {
    return {
      category: 'partly_cloudy',
      label: code === 2 ? 'Partly Cloudy' : code === 3 ? 'Overcast' : 'Misty',
      shortLabel: code === 2 ? 'Partly Cloudy' : 'Cloudy',
    };
  }
  if (
    (code >= 51 && code <= 67) ||
    (code >= 80 && code <= 82)
  ) {
    return {
      category: 'rain',
      label: code >= 80 ? 'Rain Showers' : code <= 57 ? 'Light Drizzle' : 'Rain',
      shortLabel: 'Rain',
    };
  }
  if (code === 95 || code === 96 || code === 99) {
    return {
      category: 'storm',
      label: 'Thunderstorm',
      shortLabel: 'Storm',
    };
  }
  return {
    category: 'partly_cloudy',
    label: 'Partly Cloudy',
    shortLabel: 'Cloudy',
  };
}

function getHeatTier(feelsLikeC) {
  if (feelsLikeC < 24) return 'Cool';
  if (feelsLikeC < 28) return 'Comfortable';
  if (feelsLikeC < 32) return 'Warm';
  if (feelsLikeC < 36) return 'Hot';
  if (feelsLikeC < 40) return 'Very Hot';
  return 'Extreme Heat';
}

function formatTemp(tempC, unit) {
  if (unit === 'F') {
    return Math.round((tempC * 9) / 5 + 32);
  }
  return Math.round(tempC);
}

function formatHourLabel(isoString) {
  const parts = isoString.split('T');
  if (parts.length < 2) return isoString;
  const hour24 = parseInt(parts[1].slice(0, 2), 10);
  if (Number.isNaN(hour24)) return isoString;
  const suffix = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12} ${suffix}`;
}

function buildFallbackHourly(baseTemp, baseCode, baseRain) {
  const now = new Date();
  const manilaHour = (now.getUTCHours() + 8) % 24;
  const slots = [];
  for (let i = 1; i <= 5; i += 1) {
    const h = (manilaHour + i) % 24;
    const suffix = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    const delta = i === 1 ? 0 : i <= 3 ? 1 : -1;
    slots.push({
      time: `${h12} ${suffix}`,
      tempC: Math.round((baseTemp + delta * 0.8) * 10) / 10,
      rainChance: Math.max(5, Math.min(95, baseRain + (i % 2 === 0 ? 5 : -5))),
      weatherCode: baseCode,
    });
  }
  return slots;
}

function createFallbackWeatherMap() {
  const presets = {
    buenavista: {
      tempC: 29.4,
      feelsLikeC: 33.2,
      humidity: 82,
      windKmh: 19,
      rainChance: 65,
      weatherCode: 61,
    },
    jordan: {
      tempC: 30.8,
      feelsLikeC: 34.9,
      humidity: 76,
      windKmh: 15,
      rainChance: 30,
      weatherCode: 2,
    },
    'nueva-valencia': {
      tempC: 31.6,
      feelsLikeC: 35.4,
      humidity: 72,
      windKmh: 14,
      rainChance: 15,
      weatherCode: 0,
    },
    'san-lorenzo': {
      tempC: 28.2,
      feelsLikeC: 31.8,
      humidity: 86,
      windKmh: 24,
      rainChance: 85,
      weatherCode: 95,
    },
    sibunag: {
      tempC: 30.1,
      feelsLikeC: 34.0,
      humidity: 78,
      windKmh: 16,
      rainChance: 35,
      weatherCode: 2,
    },
  };

  const map = {};
  MUNICIPALITIES.forEach((m) => {
    const p = presets[m.id];
    map[m.id] = {
      ...p,
      hourly: buildFallbackHourly(p.tempC, p.weatherCode, p.rainChance),
    };
  });
  return map;
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function getLocalAdvisory(municipalityId, weather) {
  const { category } = mapWeatherCode(weather.weatherCode);
  const isWharfTown = municipalityId === 'jordan' || municipalityId === 'buenavista';
  const wharfName = municipalityId === 'jordan' ? 'Jordan Wharf' : 'Buenavista Wharf';

  if (category === 'storm') {
    if (isWharfTown) {
      return `Thunderstorm active. Expect choppy seas and possible pumpboat delays at ${wharfName}; stay indoors until lightning clears.`;
    }
    return 'Thunderstorm nearby. Avoid open coastal roads and tall trees, and keep rain gear ready.';
  }

  if (isWharfTown && weather.windKmh >= 18) {
    return `Breezy winds (${Math.round(weather.windKmh)} km/h) around ${wharfName}. Expect spray on Iloilo Strait crossings and secure loose gear.`;
  }

  if (category === 'rain' || weather.rainChance >= 60) {
    if (isWharfTown) {
      return `Passing rain near ${wharfName}. Pack a light raincoat and allow extra time for wharf boarding.`;
    }
    return 'Rain likely across local roads. Carry an umbrella and watch for slick curves on coastal routes.';
  }

  if (weather.feelsLikeC >= 35) {
    return 'High coastal heat index. Hydrate frequently, wear breathable layers, and seek shade during midday hours.';
  }

  if (weather.feelsLikeC >= 32) {
    return 'Warm and humid island air. Bring water and sun protection if traveling between coastal barangays.';
  }

  if (isWharfTown) {
    return `Calm crossing conditions near ${wharfName}. Light breeze and clear visibility along the strait.`;
  }

  return 'Pleasant island weather with steady breezes. Great visibility for coastal travel and outdoor errands.';
}

function getSkyPalette(category, isDark) {
  if (isDark) {
    switch (category) {
      case 'clear':
        return ['#09132B', '#142952', '#1F4272'];
      case 'partly_cloudy':
        return ['#111B2E', '#1E314D', '#2C4669'];
      case 'rain':
        return ['#0D1524', '#1A2639', '#2A3B52'];
      case 'storm':
        return ['#080A14', '#16142C', '#242042'];
      default:
        return ['#111B2E', '#1E314D', '#2C4669'];
    }
  }
  switch (category) {
    case 'clear':
      return ['#2575E0', '#54A3F5', '#A5D6FF'];
    case 'partly_cloudy':
      return ['#4488D1', '#75ACE3', '#BED9F4'];
    case 'rain':
      return ['#4E6985', '#708AA6', '#A9BDD1'];
    case 'storm':
      return ['#2E3B52', '#475772', '#73849F'];
    default:
      return ['#4488D1', '#75ACE3', '#BED9F4'];
  }
}

function SkyBackdrop({ category, isDark, flashOpacity }) {
  const W = SCREEN_WIDTH;
  const H = Math.max(SCREEN_HEIGHT, 840);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFillObject}>
      <Svg width={W} height={H} viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice">
        <Defs>
          <RadialGradient id="sunGlow" cx="82%" cy="12%" r="48%">
            <Stop offset="0%" stopColor={isDark ? '#8AB4F8' : '#FFF7C2'} stopOpacity={isDark ? '0.26' : '0.85'} />
            <Stop offset="55%" stopColor={isDark ? '#4F83CC' : '#FFE082'} stopOpacity={isDark ? '0.09' : '0.28'} />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </RadialGradient>
          <SvgLinearGradient id="cloudSoft" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={isDark ? '0.16' : '0.65'} />
            <Stop offset="100%" stopColor={isDark ? '#94B8E8' : '#D9ECFF'} stopOpacity={isDark ? '0.03' : '0.12'} />
          </SvgLinearGradient>
          <SvgLinearGradient id="rainCloud" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor={isDark ? '#475569' : '#CBD5E1'} stopOpacity={isDark ? '0.62' : '0.78'} />
            <Stop offset="100%" stopColor={isDark ? '#0F172A' : '#64748B'} stopOpacity={isDark ? '0.25' : '0.25'} />
          </SvgLinearGradient>
          <SvgLinearGradient id="stormCloud" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor={isDark ? '#3B3663' : '#475569'} stopOpacity={isDark ? '0.85' : '0.78'} />
            <Stop offset="100%" stopColor={isDark ? '#090B16' : '#1E293B'} stopOpacity={isDark ? '0.45' : '0.35'} />
          </SvgLinearGradient>
        </Defs>

        {category === 'clear' && (
          <G>
            <Circle cx="320" cy="96" r="190" fill="url(#sunGlow)" />
            {isDark ? (
              <G>
                <Circle cx="44" cy="76" r="1.4" fill="#FFFFFF" opacity="0.8" />
                <Circle cx="92" cy="48" r="1.1" fill="#DBEAFE" opacity="0.65" />
                <Circle cx="136" cy="108" r="1.6" fill="#FFFFFF" opacity="0.75" />
                <Circle cx="188" cy="58" r="1.2" fill="#E0F2FE" opacity="0.6" />
                <Circle cx="246" cy="86" r="1.5" fill="#FFFFFF" opacity="0.85" />
                <Circle cx="294" cy="44" r="1.2" fill="#FFFFFF" opacity="0.55" />
                <Circle cx="348" cy="122" r="1.4" fill="#DBEAFE" opacity="0.7" />
                <Circle cx="68" cy="162" r="1.1" fill="#FFFFFF" opacity="0.5" />
                <Circle cx="212" cy="148" r="1.3" fill="#FFFFFF" opacity="0.55" />
                <Circle cx="310" cy="186" r="1.1" fill="#E0F2FE" opacity="0.45" />
                <Circle cx="28" cy="238" r="1.2" fill="#FFFFFF" opacity="0.4" />
                <Circle cx="154" cy="216" r="1" fill="#FFFFFF" opacity="0.45" />
                <Path
                  d="M312 72 A20 20 0 1 0 336 96 A16 16 0 1 1 312 72 Z"
                  fill="#E2E8F0"
                  opacity="0.35"
                />
              </G>
            ) : (
              <Circle cx="320" cy="96" r="44" fill="#FFFBEB" opacity="0.45" />
            )}
            <Path
              d="M-30 250 Q40 212 110 238 Q165 205 225 236 Q268 228 290 258 L-30 258 Z"
              fill="url(#cloudSoft)"
            />
            <Path
              d="M170 365 Q235 330 305 352 Q355 328 420 358 L420 385 L170 385 Z"
              fill="url(#cloudSoft)"
              opacity="0.7"
            />
          </G>
        )}

        {category === 'partly_cloudy' && (
          <G>
            <Circle cx="305" cy="110" r="175" fill="url(#sunGlow)" />
            {isDark && (
              <G opacity="0.55">
                <Circle cx="52" cy="64" r="1.2" fill="#FFFFFF" />
                <Circle cx="122" cy="44" r="1.4" fill="#DBEAFE" />
                <Circle cx="222" cy="60" r="1.1" fill="#FFFFFF" />
                <Circle cx="344" cy="74" r="1.3" fill="#FFFFFF" />
                <Circle cx="86" cy="126" r="1" fill="#E0F2FE" />
              </G>
            )}
            <Path
              d="M-30 175 C10 130 78 128 118 158 C154 126 226 132 254 172 C292 162 332 184 342 214 L-30 214 Z"
              fill="url(#cloudSoft)"
            />
            <Path
              d="M110 282 C152 240 220 238 262 266 C298 238 368 244 415 282 L415 318 L110 318 Z"
              fill="url(#cloudSoft)"
              opacity="0.88"
            />
            <Path
              d="M-40 420 C24 382 104 388 150 416 C196 394 252 406 286 438 L-40 438 Z"
              fill="url(#cloudSoft)"
              opacity="0.55"
            />
          </G>
        )}

        {category === 'rain' && (
          <G>
            <Path
              d="M-30 148 C18 96 96 92 146 130 C192 92 276 98 318 142 C356 128 398 148 420 182 L-30 182 Z"
              fill="url(#rainCloud)"
            />
            <Path
              d="M-40 232 C26 184 114 184 166 218 C218 184 310 188 362 224 C394 214 416 228 430 256 L-40 256 Z"
              fill="url(#rainCloud)"
              opacity="0.72"
            />
            <G stroke={isDark ? '#93C5FD' : '#E2EEFA'} strokeWidth="1.25" strokeLinecap="round" opacity={isDark ? '0.26' : '0.38'}>
              <Line x1="48" y1="190" x2="34" y2="232" />
              <Line x1="96" y1="215" x2="82" y2="258" />
              <Line x1="152" y1="186" x2="138" y2="228" />
              <Line x1="214" y1="226" x2="200" y2="268" />
              <Line x1="268" y1="196" x2="254" y2="238" />
              <Line x1="330" y1="218" x2="316" y2="260" />
              <Line x1="72" y1="304" x2="58" y2="346" />
              <Line x1="176" y1="292" x2="162" y2="334" />
              <Line x1="292" y1="312" x2="278" y2="354" />
              <Line x1="354" y1="286" x2="340" y2="328" />
              <Line x1="118" y1="396" x2="104" y2="438" />
              <Line x1="240" y1="412" x2="226" y2="454" />
            </G>
          </G>
        )}

        {category === 'storm' && (
          <G>
            <Path
              d="M-30 142 C24 84 108 82 162 122 C214 78 308 84 352 132 C384 118 408 136 426 172 L-30 172 Z"
              fill="url(#stormCloud)"
            />
            <Path
              d="M-40 228 C28 168 122 166 180 206 C238 166 328 172 378 214 C404 206 422 220 434 248 L-40 248 Z"
              fill="url(#stormCloud)"
              opacity="0.84"
            />
            <Path
              d="M278 164 L256 218 L272 218 L248 278 L286 210 L269 210 L292 164 Z"
              fill="#FDE68A"
              opacity={isDark ? '0.26' : '0.32'}
            />
            <Path
              d="M86 196 L74 232 L84 232 L70 268 L94 226 L83 226 L96 196 Z"
              fill="#E0E7FF"
              opacity={isDark ? '0.16' : '0.22'}
            />
            <G stroke={isDark ? '#A5B4FC' : '#E2E8F0'} strokeWidth="1.35" strokeLinecap="round" opacity={isDark ? '0.28' : '0.36'}>
              <Line x1="36" y1="184" x2="18" y2="234" />
              <Line x1="94" y1="210" x2="76" y2="260" />
              <Line x1="148" y1="188" x2="130" y2="238" />
              <Line x1="208" y1="224" x2="190" y2="274" />
              <Line x1="274" y1="196" x2="256" y2="246" />
              <Line x1="338" y1="216" x2="320" y2="266" />
              <Line x1="62" y1="306" x2="44" y2="356" />
              <Line x1="172" y1="296" x2="154" y2="346" />
              <Line x1="298" y1="312" x2="280" y2="362" />
              <Line x1="358" y1="292" x2="340" y2="342" />
            </G>
          </G>
        )}
      </Svg>

      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFillObject,
          {
            backgroundColor: '#EEF2FF',
            opacity: flashOpacity,
          },
        ]}
      />
    </View>
  );
}

let svgUidCounter = 0;

function GlossyWeatherSvg({ category, size = 136 }) {
  const uidRef = useRef(null);
  if (!uidRef.current) {
    svgUidCounter += 1;
    uidRef.current = `w${svgUidCounter}`;
  }
  const p = uidRef.current;

  if (category === 'clear') {
    return (
      <Svg width={size} height={size} viewBox="0 0 120 120">
        <Defs>
          <RadialGradient id={`${p}-sunOuterGlow`} cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor="#FDE047" stopOpacity="0.52" />
            <Stop offset="65%" stopColor="#FB923C" stopOpacity="0.16" />
            <Stop offset="100%" stopColor="#FB923C" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id={`${p}-sunSphere`} cx="36%" cy="32%" r="68%">
            <Stop offset="0%" stopColor="#FFFBEB" />
            <Stop offset="34%" stopColor="#FDE047" />
            <Stop offset="75%" stopColor="#F59E0B" />
            <Stop offset="100%" stopColor="#EA580C" />
          </RadialGradient>
          <SvgLinearGradient id={`${p}-sunSpec`} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.8" />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </SvgLinearGradient>
        </Defs>
        <Circle cx="60" cy="60" r="54" fill={`url(#${p}-sunOuterGlow)`} />
        <G stroke="#FDE047" strokeWidth="4.2" strokeLinecap="round" opacity="0.88">
          <Line x1="60" y1="12" x2="60" y2="21" />
          <Line x1="60" y1="99" x2="60" y2="108" />
          <Line x1="12" y1="60" x2="21" y2="60" />
          <Line x1="99" y1="60" x2="108" y2="60" />
          <Line x1="26" y1="26" x2="32.5" y2="32.5" />
          <Line x1="87.5" y1="87.5" x2="94" y2="94" />
          <Line x1="94" y1="26" x2="87.5" y2="32.5" />
          <Line x1="32.5" y1="87.5" x2="26" y2="94" />
        </G>
        <Circle cx="60" cy="60" r="30" fill={`url(#${p}-sunSphere)`} />
        <Ellipse cx="51" cy="48" rx="13" ry="8" fill={`url(#${p}-sunSpec)`} transform="rotate(-24 51 48)" />
      </Svg>
    );
  }

  if (category === 'partly_cloudy') {
    return (
      <Svg width={size} height={size} viewBox="0 0 120 120">
        <Defs>
          <RadialGradient id={`${p}-pcSunGlow`} cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor="#FDE047" stopOpacity="0.55" />
            <Stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id={`${p}-pcSun`} cx="35%" cy="30%" r="70%">
            <Stop offset="0%" stopColor="#FFFBEB" />
            <Stop offset="40%" stopColor="#FACC15" />
            <Stop offset="100%" stopColor="#EA580C" />
          </RadialGradient>
          <SvgLinearGradient id={`${p}-pcCloud`} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#FFFFFF" />
            <Stop offset="58%" stopColor="#E6F0FA" />
            <Stop offset="100%" stopColor="#B8CCE3" />
          </SvgLinearGradient>
          <SvgLinearGradient id={`${p}-pcCloudGloss`} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.92" />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </SvgLinearGradient>
        </Defs>
        <Circle cx="76" cy="42" r="36" fill={`url(#${p}-pcSunGlow)`} />
        <Circle cx="76" cy="42" r="22" fill={`url(#${p}-pcSun)`} />
        <Path
          d="M32 90 H84 C95.5 90 104 81.8 104 71 C104 61 96.4 53 86.5 52.2 C83.4 39.2 71.8 30 58 30 C42.8 30 30.4 41.6 29.2 56.4 C20.4 58.2 14 65.8 14 74.8 C14 83.4 21.8 90 32 90 Z"
          fill={`url(#${p}-pcCloud)`}
        />
        <Ellipse cx="56" cy="47" rx="18" ry="9" fill={`url(#${p}-pcCloudGloss)`} />
      </Svg>
    );
  }

  if (category === 'rain') {
    return (
      <Svg width={size} height={size} viewBox="0 0 120 120">
        <Defs>
          <SvgLinearGradient id={`${p}-rainCloudBody`} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#F1F5F9" />
            <Stop offset="52%" stopColor="#B8CBE0" />
            <Stop offset="100%" stopColor="#6D86A4" />
          </SvgLinearGradient>
          <SvgLinearGradient id={`${p}-rainCloudRim`} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.82" />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </SvgLinearGradient>
          <SvgLinearGradient id={`${p}-rainDrop`} x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#BAE6FD" />
            <Stop offset="55%" stopColor="#38BDF8" />
            <Stop offset="100%" stopColor="#0284C7" />
          </SvgLinearGradient>
        </Defs>
        <Path
          d="M31 74 H86 C97 74 105 66 105 55.8 C105 46.2 97.6 38.4 88 37.6 C85 25.2 73.8 16.5 60.4 16.5 C45.6 16.5 33.4 27.6 32.2 42 C23.6 43.8 17 51 17 59.6 C17 67.8 23.2 74 31 74 Z"
          fill={`url(#${p}-rainCloudBody)`}
        />
        <Ellipse cx="58" cy="32" rx="19" ry="8.5" fill={`url(#${p}-rainCloudRim)`} />
        <Path d="M40 82 C40 82 34 91.5 34 95.5 C34 99 36.7 101.5 40 101.5 C43.3 101.5 46 99 46 95.5 C46 91.5 40 82 40 82 Z" fill={`url(#${p}-rainDrop)`} />
        <Path d="M61 86 C61 86 55 95.5 55 99.5 C55 103 57.7 105.5 61 105.5 C64.3 105.5 67 103 67 99.5 C67 95.5 61 86 61 86 Z" fill={`url(#${p}-rainDrop)`} />
        <Path d="M82 82 C82 82 76 91.5 76 95.5 C76 99 78.7 101.5 82 101.5 C85.3 101.5 88 99 88 95.5 C88 91.5 82 82 82 82 Z" fill={`url(#${p}-rainDrop)`} />
      </Svg>
    );
  }

  return (
    <Svg width={size} height={size} viewBox="0 0 120 120">
      <Defs>
        <SvgLinearGradient id={`${p}-stormCloudBody`} x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor="#94A3B8" />
          <Stop offset="50%" stopColor="#475569" />
          <Stop offset="100%" stopColor="#1E293B" />
        </SvgLinearGradient>
        <SvgLinearGradient id={`${p}-stormRim`} x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor="#E2E8F0" stopOpacity="0.65" />
          <Stop offset="100%" stopColor="#E2E8F0" stopOpacity="0" />
        </SvgLinearGradient>
        <SvgLinearGradient id={`${p}-boltFill`} x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor="#FEF9C3" />
          <Stop offset="45%" stopColor="#FACC15" />
          <Stop offset="100%" stopColor="#EA580C" />
        </SvgLinearGradient>
        <SvgLinearGradient id={`${p}-stormDrop`} x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor="#93C5FD" />
          <Stop offset="100%" stopColor="#2563EB" />
        </SvgLinearGradient>
      </Defs>
      <Path
        d="M31 72 H86 C97 72 105 64 105 53.8 C105 44.2 97.6 36.4 88 35.6 C85 23.2 73.8 14.5 60.4 14.5 C45.6 14.5 33.4 25.6 32.2 40 C23.6 41.8 17 49 17 57.6 C17 65.8 23.2 72 31 72 Z"
        fill={`url(#${p}-stormCloudBody)`}
      />
      <Ellipse cx="58" cy="30" rx="18" ry="8" fill={`url(#${p}-stormRim)`} />
      <Path
        d="M62 64 L49 87 H60 L54 108 L76 80 H64 L71 64 Z"
        fill={`url(#${p}-boltFill)`}
      />
      <Path d="M36 81 C36 81 31.5 88.5 31.5 91.5 C31.5 94.2 33.5 96 36 96 C38.5 96 40.5 94.2 40.5 91.5 C40.5 88.5 36 81 36 81 Z" fill={`url(#${p}-stormDrop)`} />
      <Path d="M84 81 C84 81 79.5 88.5 79.5 91.5 C79.5 94.2 81.5 96 84 96 C86.5 96 88.5 94.2 88.5 91.5 C88.5 88.5 84 81 84 81 Z" fill={`url(#${p}-stormDrop)`} />
    </Svg>
  );
}

function GlassCard({ isDark, style, contentStyle, radius = 22, children }) {
  const fillColor = isDark ? 'rgba(15, 23, 42, 0.34)' : 'rgba(255, 255, 255, 0.34)';
  const borderColor = isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.62)';
  const topHighlight = isDark ? 'rgba(255, 255, 255, 0.24)' : 'rgba(255, 255, 255, 0.85)';

  return (
    <View
      style={[
        styles.glassOuter,
        {
          borderRadius: radius,
          borderColor,
          backgroundColor: fillColor,
        },
        style,
      ]}
    >
      <BlurView
        intensity={isDark ? 34 : 44}
        tint={isDark ? 'dark' : 'light'}
        style={StyleSheet.absoluteFillObject}
      />
      <View
        pointerEvents="none"
        style={[
          styles.glassTopEdge,
          {
            backgroundColor: topHighlight,
          },
        ]}
      />
      <View style={contentStyle}>{children}</View>
    </View>
  );
}

export default function App() {
  const [isDark, setIsDark] = useState(true);
  const [unit, setUnit] = useState('C');
  const [activeId, setActiveId] = useState('jordan');
  const [gpsMatchedId, setGpsMatchedId] = useState(null);
  const [weatherByMunicipality, setWeatherByMunicipality] = useState(() =>
    createFallbackWeatherMap()
  );
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [statusNotice, setStatusNotice] = useState('');

  const floatAnim = useRef(new Animated.Value(0)).current;
  const bounceAnim = useRef(new Animated.Value(1)).current;
  const flashAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: -7,
          duration: 2100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: 5,
          duration: 2100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [floatAnim]);

  const fetchAllWeather = useCallback(async (isManualRefresh = false) => {
    setIsRefreshing(true);
    if (isManualRefresh) {
      setStatusNotice('');
    }
    try {
      const response = await fetch(OPEN_METEO_URL);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const payload = await response.json();
      const entries = Array.isArray(payload) ? payload : [payload];
      if (entries.length < MUNICIPALITIES.length) {
        throw new Error('Incomplete batch response');
      }

      const nextMap = {};
      MUNICIPALITIES.forEach((m, idx) => {
        const item = entries[idx];
        const current = item?.current || {};
        const hourly = item?.hourly || {};
        const times = Array.isArray(hourly.time) ? hourly.time : [];
        const temps = Array.isArray(hourly.temperature_2m) ? hourly.temperature_2m : [];
        const probs = Array.isArray(hourly.precipitation_probability)
          ? hourly.precipitation_probability
          : [];
        const codes = Array.isArray(hourly.weather_code) ? hourly.weather_code : [];

        const currentPrefix = typeof current.time === 'string' ? current.time.slice(0, 13) : '';
        let currentHourIdx = times.findIndex((t) => t.slice(0, 13) === currentPrefix);
        if (currentHourIdx < 0) {
          currentHourIdx = times.findIndex((t) => t >= (current.time || ''));
        }
        if (currentHourIdx < 0) {
          currentHourIdx = 0;
        }

        const currentRainChance =
          typeof probs[currentHourIdx] === 'number' ? Math.round(probs[currentHourIdx]) : 20;

        const nextFive = [];
        for (let offset = 1; offset <= 5; offset += 1) {
          const i = currentHourIdx + offset;
          if (i < times.length) {
            nextFive.push({
              time: formatHourLabel(times[i]),
              tempC: typeof temps[i] === 'number' ? temps[i] : current.temperature_2m ?? 30,
              rainChance: typeof probs[i] === 'number' ? Math.round(probs[i]) : currentRainChance,
              weatherCode: typeof codes[i] === 'number' ? codes[i] : current.weather_code ?? 2,
            });
          }
        }

        const fallback = createFallbackWeatherMap()[m.id];
        nextMap[m.id] = {
          tempC: typeof current.temperature_2m === 'number' ? current.temperature_2m : fallback.tempC,
          feelsLikeC:
            typeof current.apparent_temperature === 'number'
              ? current.apparent_temperature
              : fallback.feelsLikeC,
          humidity:
            typeof current.relative_humidity_2m === 'number'
              ? Math.round(current.relative_humidity_2m)
              : fallback.humidity,
          windKmh:
            typeof current.wind_speed_10m === 'number'
              ? Math.round(current.wind_speed_10m)
              : fallback.windKmh,
          rainChance: currentRainChance,
          weatherCode:
            typeof current.weather_code === 'number' ? current.weather_code : fallback.weatherCode,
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
        position = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
      } catch (_posErr) {
        position = await Location.getLastKnownPositionAsync();
      }

      if (!position?.coords) {
        setStatusNotice('Could not read GPS · Showing current town');
        return;
      }

      const { latitude, longitude } = position.coords;
      let nearest = MUNICIPALITIES[0];
      let minDist = Infinity;

      MUNICIPALITIES.forEach((m) => {
        const d = haversineKm(latitude, longitude, m.lat, m.lon);
        if (d < minDist) {
          minDist = d;
          nearest = m;
        }
      });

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

  const activeWeather = weatherByMunicipality[activeMunicipality.id];
  const activeCondition = mapWeatherCode(activeWeather.weatherCode);
  const skyColors = getSkyPalette(activeCondition.category, isDark);
  const advisoryText = getLocalAdvisory(activeMunicipality.id, activeWeather);
  const heatTier = getHeatTier(activeWeather.feelsLikeC);

  const handleHeroTap = useCallback(() => {
    bounceAnim.stopAnimation();
    Animated.sequence([
      Animated.timing(bounceAnim, {
        toValue: 0.88,
        duration: 90,
        useNativeDriver: true,
      }),
      Animated.spring(bounceAnim, {
        toValue: 1,
        friction: 4,
        tension: 140,
        useNativeDriver: true,
      }),
    ]).start();

    if (activeCondition.category === 'storm') {
      flashAnim.stopAnimation();
      Animated.sequence([
        Animated.timing(flashAnim, {
          toValue: 0.5,
          duration: 60,
          useNativeDriver: true,
        }),
        Animated.timing(flashAnim, {
          toValue: 0.08,
          duration: 85,
          useNativeDriver: true,
        }),
        Animated.timing(flashAnim, {
          toValue: 0.34,
          duration: 55,
          useNativeDriver: true,
        }),
        Animated.timing(flashAnim, {
          toValue: 0,
          duration: 210,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [activeCondition.category, bounceAnim, flashAnim]);

  const textPrimary = isDark ? '#F8FAFC' : '#0F172A';
  const textSecondary = isDark ? 'rgba(226, 232, 240, 0.78)' : 'rgba(15, 23, 42, 0.72)';
  const textMuted = isDark ? 'rgba(203, 213, 225, 0.64)' : 'rgba(15, 23, 42, 0.58)';
  const dividerColor = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(15, 23, 42, 0.12)';
  const accentColor = isDark ? '#7DD3FC' : '#0369A1';

  return (
    <View style={styles.root}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <LinearGradient
        colors={skyColors}
        start={{ x: 0.15, y: 0 }}
        end={{ x: 0.85, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />
      <SkyBackdrop
        category={activeCondition.category}
        isDark={isDark}
        flashOpacity={flashAnim}
      />

      <SafeAreaView style={styles.safeArea}>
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
                isDark={isDark}
                radius={20}
                style={styles.iconButton}
                contentStyle={styles.iconButtonInner}
              >
                <Feather
                  name={isDark ? 'sun' : 'moon'}
                  size={18}
                  color={textPrimary}
                />
              </GlassCard>
            </Pressable>

            <View style={styles.headerCenter}>
              <View style={styles.headerTitleRow}>
                {gpsMatchedId === activeMunicipality.id && (
                  <Feather
                    name="map-pin"
                    size={15}
                    color={accentColor}
                    style={styles.gpsPinIcon}
                  />
                )}
                <Text
                  style={[styles.headerTitle, { color: textPrimary }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                >
                  {activeMunicipality.name}
                </Text>
              </View>
              <Text style={[styles.headerSubtitle, { color: textSecondary }]} numberOfLines={1}>
                Guimaras · {activeCondition.label}
              </Text>
            </View>

            <Pressable
              onPress={() => setUnit((prev) => (prev === 'C' ? 'F' : 'C'))}
              accessibilityRole="button"
              accessibilityLabel="Toggle temperature unit"
              style={({ pressed }) => [pressed && styles.pressed]}
            >
              <GlassCard
                isDark={isDark}
                radius={20}
                style={styles.iconButton}
                contentStyle={styles.iconButtonInner}
              >
                <Text style={[styles.unitToggleText, { color: textPrimary }]}>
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
              accessibilityRole="button"
              accessibilityLabel="Locate nearest Guimaras municipality"
              style={({ pressed }) => [pressed && styles.pressed]}
            >
              <GlassCard
                isDark={isDark}
                radius={999}
                contentStyle={styles.pillContent}
              >
                {isLocating ? (
                  <ActivityIndicator size="small" color={textPrimary} />
                ) : (
                  <Feather name="navigation" size={13} color={textPrimary} />
                )}
                <Text style={[styles.pillText, { color: textPrimary }]}>Locate</Text>
              </GlassCard>
            </Pressable>

            <Pressable
              onPress={() => fetchAllWeather(true)}
              disabled={isRefreshing}
              accessibilityRole="button"
              accessibilityLabel="Refresh weather data"
              style={({ pressed }) => [pressed && styles.pressed]}
            >
              <GlassCard
                isDark={isDark}
                radius={999}
                contentStyle={styles.pillContent}
              >
                {isRefreshing ? (
                  <ActivityIndicator size="small" color={textPrimary} />
                ) : (
                  <Feather name="refresh-cw" size={13} color={textPrimary} />
                )}
                <Text style={[styles.pillText, { color: textPrimary }]}>Refresh</Text>
              </GlassCard>
            </Pressable>
          </View>

          {statusNotice ? (
            <Text style={[styles.statusNotice, { color: textSecondary }]}>
              {statusNotice}
            </Text>
          ) : null}

          {/* 3. Animated 3D Hero Weather Graphic, Large Temp & Feels Like Badge */}
          <View style={styles.heroSection}>
            <Pressable
              onPress={handleHeroTap}
              accessibilityRole="button"
              accessibilityLabel="Weather illustration"
            >
              <Animated.View
                style={{
                  transform: [
                    { translateY: floatAnim },
                    { scale: bounceAnim },
                  ],
                }}
              >
                <GlossyWeatherSvg category={activeCondition.category} size={142} />
              </Animated.View>
            </Pressable>

            <Text style={[styles.heroTemp, { color: textPrimary }]}>
              {formatTemp(activeWeather.tempC, unit)}°
            </Text>

            <GlassCard
              isDark={isDark}
              radius={999}
              style={styles.feelsLikeBadge}
              contentStyle={styles.feelsLikeContent}
            >
              <Feather name="thermometer" size={13} color={accentColor} />
              <Text style={[styles.feelsLikeText, { color: textPrimary }]}>
                Feels like {formatTemp(activeWeather.feelsLikeC, unit)}° · {heatTier}
              </Text>
            </GlassCard>
          </View>

          {/* 4. 3-Column Frosted Glass Stats Card */}
          <GlassCard
            isDark={isDark}
            radius={22}
            style={styles.sectionCard}
            contentStyle={styles.statsRow}
          >
            <View style={styles.statCol}>
              <Feather name="cloud-rain" size={17} color={accentColor} />
              <Text style={[styles.statValue, { color: textPrimary }]}>
                {activeWeather.rainChance}%
              </Text>
              <Text style={[styles.statLabel, { color: textMuted }]}>Rain</Text>
            </View>

            <View style={[styles.statDivider, { backgroundColor: dividerColor }]} />

            <View style={styles.statCol}>
              <Feather name="droplet" size={17} color={accentColor} />
              <Text style={[styles.statValue, { color: textPrimary }]}>
                {activeWeather.humidity}%
              </Text>
              <Text style={[styles.statLabel, { color: textMuted }]}>Humidity</Text>
            </View>

            <View style={[styles.statDivider, { backgroundColor: dividerColor }]} />

            <View style={styles.statCol}>
              <Feather name="wind" size={17} color={accentColor} />
              <Text style={[styles.statValue, { color: textPrimary }]}>
                {activeWeather.windKmh} km/h
              </Text>
              <Text style={[styles.statLabel, { color: textMuted }]}>Wind</Text>
            </View>
          </GlassCard>

          {/* 5. Compact Advisory Card */}
          <GlassCard
            isDark={isDark}
            radius={22}
            style={styles.sectionCard}
            contentStyle={styles.advisoryContent}
          >
            <View style={styles.advisoryHeader}>
              <Feather name="compass" size={14} color={accentColor} />
              <Text style={[styles.advisoryTitle, { color: textPrimary }]}>
                Advisory
              </Text>
            </View>
            <Text style={[styles.advisoryText, { color: textSecondary }]}>
              {advisoryText}
            </Text>
          </GlassCard>

          {/* 6. Around Guimaras 2x2 Grid */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionHeading, { color: textPrimary }]}>
                Around Guimaras
              </Text>
              <Text style={[styles.sectionMeta, { color: textMuted }]}>
                Tap to view
              </Text>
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
                    style={({ pressed }) => [
                      styles.gridItem,
                      pressed && styles.pressed,
                    ]}
                  >
                    <GlassCard
                      isDark={isDark}
                      radius={20}
                      contentStyle={styles.gridCardContent}
                    >
                      <View style={styles.gridCardTop}>
                        <View style={styles.gridNameWrap}>
                          <Text
                            style={[styles.gridTownName, { color: textPrimary }]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.82}
                          >
                            {m.name}
                          </Text>
                        </View>
                        {gpsMatchedId === m.id && (
                          <Feather name="map-pin" size={12} color={accentColor} />
                        )}
                      </View>

                      <View style={styles.gridCardBottom}>
                        <View>
                          <Text style={[styles.gridTemp, { color: textPrimary }]}>
                            {formatTemp(w.tempC, unit)}°
                          </Text>
                          <Text
                            style={[styles.gridCondition, { color: textSecondary }]}
                            numberOfLines={1}
                          >
                            {cond.shortLabel}
                          </Text>
                        </View>
                        <GlossyWeatherSvg category={cond.category} size={42} />
                      </View>
                    </GlassCard>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* 7. Hourly 5-Card Forecast Strip */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionHeading, { color: textPrimary }]}>
                Hourly
              </Text>
              <Text style={[styles.sectionMeta, { color: textMuted }]}>
                Today
              </Text>
            </View>

            <View style={styles.hourlyRow}>
              {activeWeather.hourly.slice(0, 5).map((slot, index) => {
                const slotCond = mapWeatherCode(slot.weatherCode);
                return (
                  <GlassCard
                    key={`${slot.time}-${index}`}
                    isDark={isDark}
                    radius={18}
                    style={styles.hourlyCard}
                    contentStyle={styles.hourlyCardContent}
                  >
                    <Text
                      style={[styles.hourlyTime, { color: textSecondary }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.8}
                    >
                      {slot.time}
                    </Text>
                    <GlossyWeatherSvg category={slotCond.category} size={32} />
                    <Text style={[styles.hourlyTemp, { color: textPrimary }]}>
                      {formatTemp(slot.tempC, unit)}°
                    </Text>
                    <View style={styles.hourlyRainRow}>
                      <Feather name="droplet" size={9} color={accentColor} />
                      <Text style={[styles.hourlyRain, { color: textMuted }]}>
                        {slot.rainChance}%
                      </Text>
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
  root: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    paddingTop: Platform.OS === 'android' ? RNStatusBar.currentHeight || 0 : 0,
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 32,
  },
  glassOuter: {
    overflow: 'hidden',
    borderWidth: 1,
  },
  glassTopEdge: {
    position: 'absolute',
    top: 0,
    left: 12,
    right: 12,
    height: 1,
    opacity: 0.7,
  },
  pressed: {
    opacity: 0.82,
    transform: [{ scale: 0.98 }],
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  iconButton: {
    width: 40,
    height: 40,
  },
  iconButtonInner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unitToggleText: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gpsPinIcon: {
    marginRight: 5,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 12.5,
    fontWeight: '500',
    marginTop: 2,
    letterSpacing: 0.1,
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    marginBottom: 6,
  },
  pillContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  pillText: {
    fontSize: 12.5,
    fontWeight: '600',
    letterSpacing: 0.15,
  },
  statusNotice: {
    textAlign: 'center',
    fontSize: 11.5,
    fontWeight: '500',
    marginTop: 4,
    marginBottom: 2,
  },
  heroSection: {
    alignItems: 'center',
    marginTop: 6,
    marginBottom: 18,
  },
  heroTemp: {
    fontSize: 72,
    fontWeight: '200',
    letterSpacing: -3,
    lineHeight: 78,
    marginTop: -4,
    marginLeft: 14,
  },
  feelsLikeBadge: {
    marginTop: 8,
  },
  feelsLikeContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  feelsLikeText: {
    fontSize: 12.5,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  sectionCard: {
    marginBottom: 12,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 8,
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  statDivider: {
    width: 1,
    height: 36,
  },
  statValue: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 2,
  },
  statLabel: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  advisoryContent: {
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  advisoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 5,
  },
  advisoryTitle: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  advisoryText: {
    fontSize: 13,
    lineHeight: 18.5,
    fontWeight: '400',
  },
  sectionBlock: {
    marginTop: 6,
    marginBottom: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  sectionHeading: {
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  sectionMeta: {
    fontSize: 12,
    fontWeight: '500',
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  gridItem: {
    width: '48.6%',
  },
  gridCardContent: {
    paddingHorizontal: 13,
    paddingVertical: 12,
  },
  gridCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  gridNameWrap: {
    flex: 1,
    paddingRight: 4,
  },
  gridTownName: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  gridCardBottom: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  gridTemp: {
    fontSize: 26,
    fontWeight: '300',
    letterSpacing: -1,
    lineHeight: 30,
  },
  gridCondition: {
    fontSize: 11.5,
    fontWeight: '500',
    marginTop: 2,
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
    paddingVertical: 11,
    paddingHorizontal: 4,
    gap: 5,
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
    fontWeight: '500',
  },
});
