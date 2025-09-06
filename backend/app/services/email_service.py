"""
Email Service for sending resumes via SMTP
"""
import smtplib
import asyncio
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.mime.application import MIMEApplication
from typing import Dict, Any, List, Optional
import logging
from datetime import datetime

from ..core.redis_client import get_redis
from ..models.user import User

logger = logging.getLogger(__name__)

class EmailService:
    def __init__(self):
        self.redis = None
    
    async def _get_redis(self):
        if not self.redis:
            self.redis = get_redis()
        return self.redis
    
    async def send_resume_email(
        self,
        processed_content: bytes,
        email_config: Dict[str, Any],
        filename: str,
        user_id: Optional[str] = None
    ) -> Dict[str, Any]:
        """Send processed resume via email"""
        try:
            # Create message
            msg = MIMEMultipart()
            msg['From'] = email_config['sender']
            msg['To'] = email_config['recipient']
            msg['Subject'] = email_config.get('subject', 'Customized Resume')
            
            # Add body
            body = email_config.get('body', 'Please find the attached resume.')
            msg.attach(MIMEText(body, 'plain'))
            
            # Attach resume file
            attachment = MIMEApplication(processed_content, _subtype='vnd.openxmlformats-officedocument.wordprocessingml.document')
            attachment.add_header('Content-Disposition', 'attachment', filename=filename)
            msg.attach(attachment)
            
            # Send email
            smtp_config = email_config.get('smtp_config', {})
            server = smtplib.SMTP(
                smtp_config.get('server', 'smtp.gmail.com'),
                smtp_config.get('port', 587)
            )
            
            if smtp_config.get('use_tls', True):
                server.starttls()
            
            server.login(email_config['sender'], email_config.get('password', ''))
            server.send_message(msg)
            server.quit()
            
            # Log success
            logger.info(f"Email sent successfully to {email_config['recipient']}")
            
            return {
                'success': True,
                'message': f"Email sent to {email_config['recipient']}",
                'sent_at': datetime.utcnow().isoformat()
            }
            
        except Exception as e:
            logger.error(f"Email sending failed: {str(e)}")
            return {
                'success': False,
                'error': str(e)
            }
    
    async def send_bulk_emails(
        self,
        email_configs: List[Dict[str, Any]],
        batch_size: int = 5
    ) -> List[Dict[str, Any]]:
        """Send multiple emails in batches"""
        results = []
        
        for i in range(0, len(email_configs), batch_size):
            batch = email_configs[i:i + batch_size]
            batch_results = await asyncio.gather(
                *[self.send_resume_email(
                    config['processed_content'],
                    config['email_config'],
                    config['filename'],
                    config.get('user_id')
                ) for config in batch],
                return_exceptions=True
            )
            
            for j, result in enumerate(batch_results):
                if isinstance(result, Exception):
                    results.append({
                        'success': False,
                        'error': str(result),
                        'recipient': batch[j]['email_config']['recipient']
                    })
                else:
                    results.append(result)
            
            # Add delay between batches to avoid rate limiting
            if i + batch_size < len(email_configs):
                await asyncio.sleep(1)
        
        return results
    
    async def validate_smtp_config(self, smtp_config: Dict[str, Any]) -> Dict[str, Any]:
        """Validate SMTP configuration"""
        try:
            server = smtplib.SMTP(
                smtp_config.get('server', 'smtp.gmail.com'),
                smtp_config.get('port', 587)
            )
            
            if smtp_config.get('use_tls', True):
                server.starttls()
            
            # Test login if credentials provided
            if smtp_config.get('username') and smtp_config.get('password'):
                server.login(smtp_config['username'], smtp_config['password'])
            
            server.quit()
            
            return {
                'valid': True,
                'message': 'SMTP configuration is valid'
            }
            
        except Exception as e:
            return {
                'valid': False,
                'error': str(e)
            }
    
    async def get_email_templates(self) -> List[Dict[str, Any]]:
        """Get available email templates"""
        redis = await self._get_redis()
        
        try:
            templates_data = await redis.get('email_templates')
            if templates_data:
                import json
                return json.loads(templates_data)
        except Exception as e:
            logger.warning(f"Failed to load email templates: {e}")
        
        # Return default templates
        return [
            {
                'id': 'default',
                'name': 'Professional',
                'subject': 'Resume for {{position}} - {{name}}',
                'body': '''Dear Hiring Manager,

I hope this email finds you well. I am writing to express my interest in the {{position}} position at your organization.

Please find my customized resume attached, which highlights my relevant experience and skills for this role.

I would welcome the opportunity to discuss how my background and expertise can contribute to your team.

Thank you for your time and consideration.

Best regards,
{{name}}''',
                'is_default': True
            }
        ]
    
    async def save_email_template(self, template: Dict[str, Any]) -> Dict[str, Any]:
        """Save email template"""
        redis = await self._get_redis()
        
        try:
            templates = await self.get_email_templates()
            
            # Update existing or add new
            found = False
            for i, t in enumerate(templates):
                if t['id'] == template['id']:
                    templates[i] = template
                    found = True
                    break
            
            if not found:
                templates.append(template)
            
            # Save to Redis
            import json
            await redis.set('email_templates', json.dumps(templates))
            
            return {
                'success': True,
                'message': 'Template saved successfully'
            }
            
        except Exception as e:
            return {
                'success': False,
                'error': str(e)
            }
