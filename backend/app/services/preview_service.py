"""
Preview service for Resume Customizer application.
Generates previews of resume changes before actual processing.
"""
from typing import Dict, Any, List, Tuple, Optional
from io import BytesIO
import logging

from app.services.text_parser import TextParserService
from app.services.document_processor import DocumentProcessorService

logger = logging.getLogger(__name__)


class PreviewService:
    """Service for generating resume change previews."""
    
    def __init__(self):
        self.text_parser = TextParserService()
        self.document_processor = DocumentProcessorService()
    
    async def generate_preview(
        self, 
        file_data: bytes,
        input_text: str,
        tech_stacks: Dict[str, List[str]] = None
    ) -> Dict[str, Any]:
        """
        Generate a preview of changes that will be made to the resume.
        
        Args:
            file_data: Resume file data (DOCX bytes)
            input_text: Tech stack input text
            tech_stacks: Pre-parsed tech stacks (optional)
            
        Returns:
            Preview result dictionary
        """
        try:
            # Parse tech stacks if not provided
            if not tech_stacks:
                parsed_result = await self.text_parser.parse_resume_async(file_data)
                if not parsed_result.get('success'):
                    return {
                        'success': False,
                        'error': 'Failed to parse resume content',
                        'details': parsed_result.get('error', 'Unknown parsing error')
                    }
                
                # Extract tech stacks from parsing
                selected_points = parsed_result.get('selected_points', [])
                tech_stacks_used = parsed_result.get('tech_stacks_used', [])
                
                if not selected_points or not tech_stacks_used:
                    return {
                        'success': False,
                        'error': 'Could not parse tech stacks from input',
                        'input_text': input_text
                    }
            else:
                selected_points = []
                tech_stacks_used = list(tech_stacks.keys())
                
                # Flatten all points from tech stacks
                for stack_points in tech_stacks.values():
                    selected_points.extend(stack_points)
            
            # Parse document and find projects
            doc_result = await self.document_processor.parse_document_async(file_data)
            if not doc_result.get('success'):
                return {
                    'success': False,
                    'error': 'Failed to parse document structure',
                    'details': doc_result.get('error', 'Unknown document parsing error')
                }
            
            projects = doc_result.get('projects', [])
            if not projects:
                return {
                    'success': False,
                    'error': 'No projects with Responsibilities sections found',
                    'suggestion': 'Ensure your resume has projects with "Responsibilities" or "Key Achievements" sections'
                }
            
            # Generate distribution plan (without actually modifying the document)
            distribution_plan = await self._create_distribution_plan(
                projects, selected_points, tech_stacks_used
            )
            
            # Generate preview content
            preview_content = await self._generate_preview_content(
                doc_result.get('content', ''),
                distribution_plan,
                projects
            )
            
            # Calculate statistics
            stats = self._calculate_preview_stats(distribution_plan, projects)
            
            return {
                'success': True,
                'preview_content': preview_content,
                'distribution_plan': distribution_plan,
                'projects': projects,
                'tech_stacks_used': tech_stacks_used,
                'selected_points': selected_points,
                'stats': stats,
                'changes_summary': self._create_changes_summary(distribution_plan, stats)
            }
            
        except Exception as e:
            logger.error(f"Preview generation failed: {str(e)}")
            return {
                'success': False,
                'error': f'Preview generation failed: {str(e)}',
                'technical_error': str(e)
            }
    
    async def _create_distribution_plan(
        self,
        projects: List[Dict[str, Any]],
        selected_points: List[str],
        tech_stacks_used: List[str]
    ) -> Dict[str, Any]:
        """Create a plan for how points will be distributed across projects."""
        
        if not projects or not selected_points:
            return {'distributions': [], 'total_points': 0}
        
        # Use round-robin distribution logic similar to original
        distributions = []
        points_per_project = len(selected_points) // len(projects)
        remaining_points = len(selected_points) % len(projects)
        
        point_index = 0
        for i, project in enumerate(projects):
            # Calculate points for this project
            project_points_count = points_per_project
            if i < remaining_points:
                project_points_count += 1
            
            if project_points_count > 0:
                # Get points for this project
                project_points = selected_points[point_index:point_index + project_points_count]
                point_index += project_points_count
                
                # Create mixed tech stacks for this project (round-robin style)
                mixed_tech_stacks = {}
                for j, point in enumerate(project_points):
                    tech_stack = tech_stacks_used[j % len(tech_stacks_used)]
                    if tech_stack not in mixed_tech_stacks:
                        mixed_tech_stacks[tech_stack] = []
                    mixed_tech_stacks[tech_stack].append(point)
                
                distributions.append({
                    'project_title': project.get('title', f'Project {i + 1}'),
                    'project_index': i,
                    'points_to_add': project_points,
                    'points_count': len(project_points),
                    'mixed_tech_stacks': mixed_tech_stacks,
                    'insertion_point': project.get('responsibilities_start', 0)
                })
        
        return {
            'distributions': distributions,
            'total_points': len(selected_points),
            'total_projects': len(projects),
            'tech_stacks_count': len(tech_stacks_used)
        }
    
    async def _generate_preview_content(
        self,
        original_content: str,
        distribution_plan: Dict[str, Any],
        projects: List[Dict[str, Any]]
    ) -> str:
        """Generate preview content showing what the final resume will look like."""
        
        preview_sections = []
        
        # Add summary
        stats = distribution_plan
        preview_sections.append(f"📊 PREVIEW SUMMARY")
        preview_sections.append(f"• Total points to add: {stats['total_points']}")
        preview_sections.append(f"• Projects to enhance: {stats['total_projects']}")
        preview_sections.append(f"• Tech stacks involved: {stats['tech_stacks_count']}")
        preview_sections.append("")
        
        # Show distribution for each project
        for dist in distribution_plan.get('distributions', []):
            preview_sections.append(f"🎯 {dist['project_title']}")
            preview_sections.append(f"   Points to add: {dist['points_count']}")
            
            # Show tech stack breakdown
            for tech_stack, points in dist['mixed_tech_stacks'].items():
                preview_sections.append(f"   📝 {tech_stack}: {len(points)} points")
                for point in points[:2]:  # Show first 2 points as preview
                    preview_sections.append(f"      • {point}")
                if len(points) > 2:
                    preview_sections.append(f"      ... and {len(points) - 2} more")
            
            preview_sections.append("")
        
        return "\n".join(preview_sections)
    
    def _calculate_preview_stats(
        self,
        distribution_plan: Dict[str, Any],
        projects: List[Dict[str, Any]]
    ) -> Dict[str, Any]:
        """Calculate statistics for the preview."""
        
        distributions = distribution_plan.get('distributions', [])
        
        # Points per project breakdown
        points_per_project = {}
        tech_stack_usage = {}
        
        for dist in distributions:
            project_title = dist['project_title']
            points_per_project[project_title] = dist['points_count']
            
            # Count tech stack usage
            for tech_stack, points in dist['mixed_tech_stacks'].items():
                if tech_stack not in tech_stack_usage:
                    tech_stack_usage[tech_stack] = 0
                tech_stack_usage[tech_stack] += len(points)
        
        return {
            'points_per_project': points_per_project,
            'tech_stack_usage': tech_stack_usage,
            'total_projects_enhanced': len(distributions),
            'total_points_distributed': distribution_plan.get('total_points', 0),
            'average_points_per_project': (
                distribution_plan.get('total_points', 0) / max(len(distributions), 1)
            )
        }
    
    def _create_changes_summary(
        self,
        distribution_plan: Dict[str, Any],
        stats: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Create a human-readable summary of changes."""
        
        distributions = distribution_plan.get('distributions', [])
        
        # Create change descriptions
        changes = []
        for dist in distributions:
            project = dist['project_title']
            count = dist['points_count']
            tech_stacks = list(dist['mixed_tech_stacks'].keys())
            
            change_desc = f"Add {count} points to '{project}'"
            if len(tech_stacks) > 1:
                change_desc += f" (mixed from {len(tech_stacks)} tech stacks)"
            else:
                change_desc += f" (from {tech_stacks[0]})"
            
            changes.append(change_desc)
        
        return {
            'changes': changes,
            'summary': f"Will enhance {len(distributions)} projects with {distribution_plan.get('total_points', 0)} total points",
            'tech_stacks_involved': stats.get('tech_stack_usage', {}),
            'estimated_time': "< 5 seconds",  # Based on processing performance
            'reversible': False,  # Changes are permanent once applied
            'backup_recommended': True
        }
    
    async def compare_versions(
        self,
        original_file: bytes,
        preview_data: Dict[str, Any]
    ) -> Dict[str, Any]:
        """
        Compare original and preview versions side by side.
        
        Args:
            original_file: Original resume file bytes
            preview_data: Preview data from generate_preview
            
        Returns:
            Comparison result
        """
        try:
            # Parse original document
            original_result = await self.document_processor.parse_document_async(original_file)
            if not original_result.get('success'):
                return {
                    'success': False,
                    'error': 'Failed to parse original document'
                }
            
            original_projects = original_result.get('projects', [])
            distribution_plan = preview_data.get('distribution_plan', {})
            
            # Create comparison data
            comparisons = []
            for i, project in enumerate(original_projects):
                # Find corresponding distribution
                corresponding_dist = None
                for dist in distribution_plan.get('distributions', []):
                    if dist['project_index'] == i:
                        corresponding_dist = dist
                        break
                
                comparison = {
                    'project_title': project.get('title', f'Project {i + 1}'),
                    'original_points_count': len(project.get('responsibilities', [])),
                    'new_points_count': 0,
                    'points_to_add': [],
                    'tech_stacks_added': []
                }
                
                if corresponding_dist:
                    comparison['new_points_count'] = corresponding_dist['points_count']
                    comparison['points_to_add'] = corresponding_dist['points_to_add']
                    comparison['tech_stacks_added'] = list(corresponding_dist['mixed_tech_stacks'].keys())
                
                comparison['total_after'] = (
                    comparison['original_points_count'] + comparison['new_points_count']
                )
                
                comparisons.append(comparison)
            
            return {
                'success': True,
                'comparisons': comparisons,
                'summary': {
                    'total_original_points': sum(c['original_points_count'] for c in comparisons),
                    'total_new_points': sum(c['new_points_count'] for c in comparisons),
                    'total_after_points': sum(c['total_after'] for c in comparisons),
                    'projects_affected': len([c for c in comparisons if c['new_points_count'] > 0])
                }
            }
            
        except Exception as e:
            logger.error(f"Version comparison failed: {str(e)}")
            return {
                'success': False,
                'error': f'Comparison failed: {str(e)}'
            }


# Singleton instance
_preview_service = None


def get_preview_service() -> PreviewService:
    """Get or create the preview service instance."""
    global _preview_service
    if _preview_service is None:
        _preview_service = PreviewService()
    return _preview_service
