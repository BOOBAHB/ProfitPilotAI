#!/bin/bash

# Quantum AI Trader - VPS Deployment Script
# Run this script on a fresh Ubuntu 22.04+ VPS

set -e

echo "=========================================="
echo "  Quantum AI Trader - VPS Setup Script"
echo "=========================================="

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if running as root
if [ "$EUID" -eq 0 ]; then
    echo -e "${YELLOW}Warning: Running as root. Creating a dedicated user is recommended.${NC}"
fi

echo -e "\n${GREEN}Step 1: Updating system packages...${NC}"
sudo apt update && sudo apt upgrade -y

echo -e "\n${GREEN}Step 2: Installing required dependencies...${NC}"
sudo apt install -y curl git build-essential

echo -e "\n${GREEN}Step 3: Installing Node.js 20...${NC}"
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

echo -e "\n${GREEN}Step 4: Verifying Node.js installation...${NC}"
node --version
npm --version

echo -e "\n${GREEN}Step 5: Installing PM2 (Process Manager)...${NC}"
sudo npm install -g pm2

echo -e "\n${GREEN}Step 6: Installing PostgreSQL client...${NC}"
sudo apt install -y postgresql-client

echo -e "\n${GREEN}Step 7: Creating application directory...${NC}"
APP_DIR="$HOME/quantum-trader"
mkdir -p $APP_DIR
cd $APP_DIR

echo -e "\n${GREEN}Step 8: Cloning repository...${NC}"
echo -e "${YELLOW}Please enter your Git repository URL (or press Enter to skip if copying files manually):${NC}"
read -r GIT_URL

if [ -n "$GIT_URL" ]; then
    git clone $GIT_URL .
else
    echo -e "${YELLOW}Skipping git clone. Please copy your project files to: $APP_DIR${NC}"
fi

echo -e "\n${GREEN}Step 9: Setting up environment variables...${NC}"
ENV_FILE="$APP_DIR/.env"

if [ ! -f "$ENV_FILE" ]; then
    echo -e "${YELLOW}Creating .env file...${NC}"
    
    echo "Enter your DATABASE_URL (PostgreSQL connection string):"
    read -r DATABASE_URL
    
    echo "Enter your METAAPI_TOKEN:"
    read -r METAAPI_TOKEN
    
    cat > $ENV_FILE << EOF
# Database Configuration
DATABASE_URL=$DATABASE_URL
PGDATABASE=neondb
PGHOST=your-db-host.neon.tech
PGUSER=your-username
PGPASSWORD=your-password
PGPORT=5432

# MetaAPI Configuration
METAAPI_TOKEN=$METAAPI_TOKEN

# Server Configuration
NODE_ENV=production
PORT=5000
EOF

    echo -e "${GREEN}.env file created successfully${NC}"
else
    echo -e "${YELLOW}.env file already exists, skipping...${NC}"
fi

echo -e "\n${GREEN}Step 10: Installing npm dependencies...${NC}"
if [ -f "package.json" ]; then
    npm install
else
    echo -e "${YELLOW}No package.json found. Please copy your project files first.${NC}"
fi

echo -e "\n${GREEN}Step 11: Building the application...${NC}"
if [ -f "package.json" ]; then
    npm run build
fi

echo -e "\n${GREEN}Step 12: Setting up PM2...${NC}"
if [ -f "deploy/ecosystem.config.js" ]; then
    pm2 start deploy/ecosystem.config.js
    pm2 save
    pm2 startup
else
    echo -e "${YELLOW}PM2 config not found. You can start manually with: pm2 start dist/index.js --name quantum-trader${NC}"
fi

echo -e "\n${GREEN}=========================================="
echo "  Setup Complete!"
echo "==========================================${NC}"
echo ""
echo "Next steps:"
echo "1. If you didn't clone via Git, copy your project files to: $APP_DIR"
echo "2. Update the .env file with your actual credentials"
echo "3. Run 'npm install' and 'npm run build'"
echo "4. Start the app with: pm2 start deploy/ecosystem.config.js"
echo "5. View logs with: pm2 logs quantum-trader"
echo "6. Monitor with: pm2 monit"
echo ""
echo -e "${YELLOW}Useful PM2 Commands:${NC}"
echo "  pm2 status          - Check app status"
echo "  pm2 restart all     - Restart all apps"
echo "  pm2 logs            - View logs"
echo "  pm2 monit           - Real-time monitoring"
echo ""
