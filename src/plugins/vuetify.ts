import { h } from 'vue';
import { type ThemeDefinition, type IconSet, type IconProps, createVuetify } from 'vuetify';
import { MDI_BY_NAME } from './mdiNames';
import { aliases, mdi } from 'vuetify/iconsets/mdi-svg';
import { mdiMagnify } from '@mdi/js';
import * as components from 'vuetify/components';
import * as directives from 'vuetify/directives';

const light: ThemeDefinition = {
  dark: false,
  variables: {
    'border-color': '#d9dfe9',
    'carousel-control-size': 10,
    gradient: 'linear-gradient(250.38deg, #fff0f4 2.39%, #ff9db7 34.42%, #ed275f 60.95%, #c8174c 84.83%, #7d1235 104.37%)',
    gradient2: 'linear-gradient(to right, #c8174c, #ed275f)',
    'card-shadow': '0 1px 0 rgba(14,26,48,.04)',
    'medium-opacity': 0.85,
    'high-opacity': 1
  },
  colors: {
    primary: '#e8245c',
    secondary: '#0e1a30',
    info: '#2f6fed',
    success: '#11875d',
    accent: '#FFAB91',
    warning: '#b7861a',
    error: '#c8243f',
    lightprimary: '#fde9ef',
    lightsecondary: '#eef1f6',
    lightsuccess: '#e3f4ec',
    lighterror: '#FFE7D3',
    lightwarning: '#fbf3df',
    darkText: '#0e1a30',
    lightText: '#59667d',
    darkprimary: '#b5123f',
    darksecondary: '#7a7878',
    borderLight: '#e8ecf2',
    inputBorder: '#a1a1a5',
    containerBg: '#eef1f6',
    surface: '#fff',
    'on-surface-variant': '#fff',
    facebook: '#4267b2',
    twitter: '#1da1f2',
    linkedin: '#0e76a8',
    gray100: '#f5f5f5',
    primary200: '#a1d2ff',
    secondary200: '#eeeeee'
  }
};

// Lets templates use icon="mdi-name" with the SVG icon set.
const mdiNamed: IconSet = {
  component: (props: IconProps) => h(mdi.component, { ...props, icon: typeof props.icon === 'string' && props.icon.startsWith('mdi-') ? (MDI_BY_NAME[props.icon] || props.icon) : props.icon })
};

export default createVuetify({
  components,
  directives,
  icons: {
    defaultSet: 'mdi',
    aliases: {
      ...aliases,
      magnify: mdiMagnify
    },
    sets: {
      mdi: mdiNamed
    }
  },
  theme: {
    defaultTheme: 'light',
    themes: {
      light
    }
  },
  defaults: {
    VBtn: {},
    VCard: {
      rounded: 'md'
    },
    VTextField: {
      rounded: 'lg'
    },
    VTooltip: {
      // set v-tooltip default location to top
      location: 'top'
    }
  }
});
