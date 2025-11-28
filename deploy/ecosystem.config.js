// PM2 Ecosystem Configuration for Quantum AI Trader
// This file configures how PM2 manages the trading bot

module.exports = {
  apps: [
    {
      name: 'quantum-trader',
      script: 'dist/index.js',
      cwd: '/root/quantum-trader', // Update this to your app directory
      
      // Environment
      env: {
        NODE_ENV: 'production',
        PORT: 5000,
      },
      
      // Process management
      instances: 1, // Single instance for trading (avoid duplicate trades)
      exec_mode: 'fork',
      
      // Auto-restart configuration
      autorestart: true,
      watch: false,
      max_memory_restart: '500M',
      
      // Restart delays (important for trading - avoid rapid restarts)
      restart_delay: 5000, // 5 second delay between restarts
      max_restarts: 10,
      min_uptime: 10000, // Minimum uptime before considered "started"
      
      // Logging
      log_file: './logs/combined.log',
      out_file: './logs/out.log',
      error_file: './logs/error.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      merge_logs: true,
      
      // Graceful shutdown (important for closing positions cleanly)
      kill_timeout: 10000, // 10 seconds to cleanup before force kill
      listen_timeout: 10000,
      
      // Cron restart (optional - restart daily at 4 AM UTC for maintenance)
      // cron_restart: '0 4 * * *',
    },
  ],
};
