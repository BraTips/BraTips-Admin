import {
  DashboardOutlined,
  TrophyOutlined,
  TeamOutlined,
  CalendarOutlined,
  UserOutlined,
  ThunderboltOutlined,
  BarChartOutlined,
  LineChartOutlined,
  SettingOutlined,
  CloudSyncOutlined,
  FlagOutlined,
  LogoutOutlined,
  RobotOutlined,
  SoundOutlined,
  CreditCardOutlined,
  MailOutlined
} from '@ant-design/icons-vue';

export interface menu {
  header?: string; title?: string; icon?: object; to?: string; divider?: boolean;
  chip?: string; chipColor?: string; chipVariant?: string; children?: menu[];
  disabled?: boolean; type?: string; subCaption?: string;
}

const sidebarItem: menu[] = [
  { header: 'Overview' },
  { title: 'Dashboard', icon: DashboardOutlined, to: '/dashboard' },
  { title: 'Analytics', icon: BarChartOutlined, to: '/analytics' },

  { header: 'Predictions' },
  { title: 'AI Control', icon: RobotOutlined, to: '/ai-control' },
  { title: 'AI performance', icon: LineChartOutlined, to: '/ai-performance' },
  { title: 'Learning trial', icon: RobotOutlined, to: '/learning' },
  { title: 'Sports & AI Tipsters', icon: TrophyOutlined, to: '/sports-ai' },
  { title: 'Predictions', icon: LineChartOutlined, to: '/predictions' },
  { title: 'Results history', icon: LineChartOutlined, to: '/prediction-history' },
  { title: 'Bet of the Day', icon: ThunderboltOutlined, to: '/bet-of-day' },
  { title: 'Accumulators', icon: ThunderboltOutlined, to: '/accumulator' },
  { title: 'Betting', icon: BarChartOutlined, to: '/betting' },

  { header: 'Growth' },
  { title: 'Marketing', icon: SoundOutlined, to: '/marketing' },
  { title: 'Premium & passes', icon: CreditCardOutlined, to: '/premium' },

  { header: 'Tipsters' },
  { title: 'Applications', icon: UserOutlined, to: '/tipsters/applications', chip: 'Review', chipColor: 'warning' },
  { title: 'Approved tipsters', icon: TeamOutlined, to: '/tipsters' },
  { title: 'Rewards', icon: TrophyOutlined, to: '/tipsters/rewards' },

  { header: 'Business' },
  { title: 'Users', icon: UserOutlined, to: '/users' },
  { title: 'Email users', icon: MailOutlined, to: '/email-users' },
  { title: 'Billing', icon: CreditCardOutlined, to: '/billing' },
  { title: 'Reports', icon: FlagOutlined, to: '/reports' },

  { header: 'Football data' },
  { title: 'Matches', icon: CalendarOutlined, to: '/matches' },
  { title: 'Leagues', icon: TrophyOutlined, to: '/leagues' },
  { title: 'Teams', icon: TeamOutlined, to: '/teams' },
  { title: 'Seasons', icon: CalendarOutlined, to: '/seasons' },
  { title: 'Odds', icon: BarChartOutlined, to: '/odds' },
  { title: 'Match stats', icon: LineChartOutlined, to: '/xgoals' },
  { title: 'Trends', icon: ThunderboltOutlined, to: '/trends' },

  { header: 'System' },
  { title: 'Data sync', icon: CloudSyncOutlined, to: '/sync' },
  { title: 'Settings', icon: SettingOutlined, to: '/settings' },
  { title: 'Email', icon: MailOutlined, to: '/settings/email' }
];
export default sidebarItem;
