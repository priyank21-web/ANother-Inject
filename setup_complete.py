#!/usr/bin/env python3
"""
Resume Customizer Pro - Complete Setup Script
Automates the setup of the entire application stack.
"""

import os
import sys
import subprocess
import shutil
import secrets
from pathlib import Path
from typing import Dict, Any


class SetupManager:
    """Manages the complete setup process for Resume Customizer Pro."""
    
    def __init__(self):
        self.root_dir = Path(__file__).parent.absolute()
        self.backend_dir = self.root_dir / "backend"
        self.frontend_dir = self.root_dir / "frontend"
        self.env_file = self.root_dir / ".env"
        self.frontend_env_file = self.frontend_dir / ".env.local"
        
    def print_step(self, step: str, description: str = ""):
        """Print formatted setup step."""
        print(f"\n{'='*60}")
        print(f"🚀 {step}")
        if description:
            print(f"   {description}")
        print('='*60)
    
    def print_success(self, message: str):
        """Print success message."""
        print(f"✅ {message}")
    
    def print_error(self, message: str):
        """Print error message."""
        print(f"❌ {message}")
    
    def print_warning(self, message: str):
        """Print warning message."""
        print(f"⚠️  {message}")
    
    def run_command(self, command: str, cwd: Path = None, check: bool = True) -> bool:
        """Run a shell command."""
        try:
            result = subprocess.run(
                command, 
                shell=True, 
                cwd=cwd or self.root_dir,
                capture_output=True,
                text=True,
                check=check
            )
            return True
        except subprocess.CalledProcessError as e:
            self.print_error(f"Command failed: {command}")
            self.print_error(f"Error: {e.stderr}")
            return False
    
    def check_prerequisites(self) -> bool:
        """Check if all prerequisites are installed."""
        self.print_step("Checking Prerequisites")
        
        prerequisites = {
            "python": "python --version",
            "node": "node --version",
            "npm": "npm --version",
            "docker": "docker --version",
            "docker-compose": "docker-compose --version"
        }
        
        missing = []
        for name, command in prerequisites.items():
            if not self.run_command(command, check=False):
                missing.append(name)
            else:
                self.print_success(f"{name} is installed")
        
        if missing:
            self.print_error(f"Missing prerequisites: {', '.join(missing)}")
            self.print_warning("Please install missing prerequisites and run setup again")
            return False
        
        return True
    
    def setup_environment_files(self):
        """Set up environment configuration files."""
        self.print_step("Setting Up Environment Files")
        
        # Generate secure secret key
        secret_key = secrets.token_urlsafe(64)
        
        # Backend .env file
        if not self.env_file.exists():
            env_example = self.root_dir / ".env.example"
            if env_example.exists():
                # Copy and modify the example file
                with open(env_example, 'r') as f:
                    content = f.read()
                
                # Replace the default secret key with a secure one
                content = content.replace(
                    'your-super-secret-key-here-change-in-production-make-it-long-and-random',
                    secret_key
                )
                
                with open(self.env_file, 'w') as f:
                    f.write(content)
                
                self.print_success("Created .env file with secure secret key")
            else:
                self.print_error(".env.example file not found")
        else:
            self.print_warning(".env file already exists, skipping")
        
        # Frontend .env.local file
        if not self.frontend_env_file.exists():
            frontend_env_example = self.frontend_dir / ".env.local.example"
            if frontend_env_example.exists():
                shutil.copy2(frontend_env_example, self.frontend_env_file)
                self.print_success("Created frontend/.env.local file")
            else:
                # Create a basic frontend env file
                frontend_env_content = '''# Next.js Frontend Environment Variables
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_WS_URL=ws://localhost:8000
NEXT_PUBLIC_APP_NAME="Resume Customizer Pro"
NODE_ENV=development
NEXT_TELEMETRY_DISABLED=1
'''
                with open(self.frontend_env_file, 'w') as f:
                    f.write(frontend_env_content)
                self.print_success("Created basic frontend/.env.local file")
        else:
            self.print_warning("frontend/.env.local file already exists, skipping")
    
    def setup_backend(self):
        """Set up the backend application."""
        self.print_step("Setting Up Backend", "Installing Python dependencies")
        
        # Check if virtual environment exists
        venv_path = self.backend_dir / "venv"
        
        if not venv_path.exists():
            self.print_warning("Creating Python virtual environment...")
            if not self.run_command("python -m venv venv", cwd=self.backend_dir):
                return False
        
        # Install dependencies
        pip_cmd = "venv/Scripts/pip" if os.name == 'nt' else "venv/bin/pip"
        if not self.run_command(f"{pip_cmd} install -r requirements.txt", cwd=self.backend_dir):
            return False
        
        self.print_success("Backend dependencies installed")
        return True
    
    def setup_frontend(self):
        """Set up the frontend application."""
        self.print_step("Setting Up Frontend", "Installing Node.js dependencies")
        
        # Install npm dependencies
        if not self.run_command("npm install", cwd=self.frontend_dir):
            return False
        
        self.print_success("Frontend dependencies installed")
        return True
    
    def setup_docker_environment(self):
        """Set up Docker environment."""
        self.print_step("Setting Up Docker Environment")
        
        # Check if Docker Compose files exist
        docker_compose_file = self.root_dir / "docker-compose.yml"
        if not docker_compose_file.exists():
            self.print_error("docker-compose.yml not found")
            return False
        
        # Create necessary directories
        directories = ["uploads", "processed", "data"]
        for directory in directories:
            dir_path = self.root_dir / directory
            dir_path.mkdir(exist_ok=True)
            self.print_success(f"Created {directory} directory")
        
        self.print_success("Docker environment prepared")
        return True
    
    def create_startup_scripts(self):
        """Create convenient startup scripts."""
        self.print_step("Creating Startup Scripts")
        
        # Development startup script
        if os.name == 'nt':  # Windows
            dev_script = self.root_dir / "start_dev.bat"
            dev_content = '''@echo off
echo Starting Resume Customizer Pro in Development Mode...
docker-compose up -d
echo.
echo Services starting up...
echo Backend will be available at: http://localhost:8000
echo Frontend will be available at: http://localhost:3000
echo.
echo To view logs: docker-compose logs -f
echo To stop: docker-compose down
'''
        else:  # Unix/Linux/macOS
            dev_script = self.root_dir / "start_dev.sh"
            dev_content = '''#!/bin/bash
echo "Starting Resume Customizer Pro in Development Mode..."
docker-compose up -d

echo ""
echo "Services starting up..."
echo "Backend will be available at: http://localhost:8000"
echo "Frontend will be available at: http://localhost:3000"
echo ""
echo "To view logs: docker-compose logs -f"
echo "To stop: docker-compose down"
'''
        
        with open(dev_script, 'w') as f:
            f.write(dev_content)
        
        if not os.name == 'nt':
            os.chmod(dev_script, 0o755)
        
        self.print_success("Created development startup script")
    
    def display_completion_info(self):
        """Display setup completion information."""
        self.print_step("🎉 Setup Complete!", "Your Resume Customizer Pro is ready!")
        
        print("""
📋 NEXT STEPS:

1. Start the application:
   - Windows: run start_dev.bat
   - Unix/Linux/macOS: ./start_dev.sh
   - Or manually: docker-compose up -d

2. Wait for services to start (30-60 seconds)

3. Access the application:
   - Frontend: http://localhost:3000
   - Backend API: http://localhost:8000
   - API Documentation: http://localhost:8000/docs

4. Create your first admin user:
   docker-compose exec backend python -c "
   from app.models.user import User
   from app.core.database import get_db_session
   import asyncio
   
   async def create_admin():
       async with get_db_session() as db:
           admin = User(
               username='admin',
               email='admin@example.com',
               role='ADMIN'
           )
           admin.set_password('admin123')
           db.add(admin)
           await db.commit()
           print('Admin user created!')
   
   asyncio.run(create_admin())
   "

5. Login with:
   Email: admin@example.com
   Password: admin123

📚 DOCUMENTATION:
   - Main README: README.md
   - Migration Info: MIGRATION_COMPLETE.md
   - API Documentation: http://localhost:8000/docs

🛠️ DEVELOPMENT:
   - View logs: docker-compose logs -f
   - Stop services: docker-compose down
   - Restart: docker-compose restart

🚀 PRODUCTION:
   - Use: docker-compose -f docker-compose.prod.yml up -d
   - Remember to update environment variables for production

""")
    
    def run_setup(self):
        """Run the complete setup process."""
        print("""
🌟 Resume Customizer Pro Setup
===============================
This script will set up your complete Resume Customizer Pro environment.
""")
        
        try:
            # Check prerequisites
            if not self.check_prerequisites():
                sys.exit(1)
            
            # Set up environment files
            self.setup_environment_files()
            
            # Set up backend (optional for Docker-only setup)
            self.print_warning("Backend setup (virtual env) is optional with Docker")
            response = input("Do you want to set up Python virtual environment? (y/N): ").strip().lower()
            if response in ['y', 'yes']:
                if not self.setup_backend():
                    self.print_error("Backend setup failed")
                    sys.exit(1)
            
            # Set up frontend (optional for Docker-only setup) 
            self.print_warning("Frontend setup (npm install) is optional with Docker")
            response = input("Do you want to install npm dependencies locally? (y/N): ").strip().lower()
            if response in ['y', 'yes']:
                if not self.setup_frontend():
                    self.print_error("Frontend setup failed")
                    sys.exit(1)
            
            # Set up Docker environment
            if not self.setup_docker_environment():
                self.print_error("Docker setup failed")
                sys.exit(1)
            
            # Create startup scripts
            self.create_startup_scripts()
            
            # Display completion info
            self.display_completion_info()
            
        except KeyboardInterrupt:
            self.print_error("Setup cancelled by user")
            sys.exit(1)
        except Exception as e:
            self.print_error(f"Setup failed with error: {e}")
            sys.exit(1)


if __name__ == "__main__":
    setup = SetupManager()
    setup.run_setup()
