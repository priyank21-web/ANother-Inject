"""
Document processing service - migrated and enhanced from original Streamlit app.
Handles Word document parsing, project detection, and formatting preservation.
"""
from typing import List, Dict, Any, Optional, Tuple
from docx import Document
from docx.shared import Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.text.paragraph import Paragraph
from docx.text.run import Run
from docx.oxml import parse_xml
from docx.oxml.ns import qn
import re

from app.core.config import DOC_PROCESSING_CONFIG


class ProjectInfo:
    """Container for project information detected in resumes."""
    
    def __init__(self, title: str, start_idx: int, end_idx: int, role: str = "", company: str = "", date_range: str = ""):
        self.title = title
        self.start_idx = start_idx
        self.end_idx = end_idx
        self.role = role
        self.company = company
        self.date_range = date_range
        self.bullet_points = []
    
    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary representation."""
        return {
            "title": self.title,
            "start_idx": self.start_idx,
            "end_idx": self.end_idx,
            "role": self.role,
            "company": self.company,
            "date_range": self.date_range,
            "bullet_points": self.bullet_points
        }


class BulletFormatting:
    """Container for bullet point formatting information."""
    
    def __init__(self):
        self.marker = "•"
        self.font_name = None
        self.font_size = None
        self.font_color = None
        self.bold = False
        self.italic = False
        self.underline = False
        self.indent = None
        self.alignment = None
        self.spacing_before = None
        self.spacing_after = None


class DocumentProcessor:
    """Service for processing Word documents and detecting resume structure."""
    
    def __init__(self):
        self.config = DOC_PROCESSING_CONFIG
    
    def find_projects_in_document(self, doc: Document) -> List[Dict[str, Any]]:
        """
        Find projects in document using multiple detection strategies.
        
        Args:
            doc: Word document to analyze
            
        Returns:
            List of project dictionaries with detection metadata
        """
        projects = []
        current_project = None
        in_responsibilities = False
        
        for i, para in enumerate(doc.paragraphs):
            text = para.text.strip()
            
            # Skip empty paragraphs
            if not text:
                continue
            
            # Check if this is a project/job heading
            if self._is_potential_project_heading(text, para):
                # Save previous project if exists
                if current_project:
                    projects.append(current_project.to_dict())
                
                # Parse project information
                role, company, date_range = self._parse_project_header(text)
                
                current_project = ProjectInfo(
                    title=text,
                    start_idx=i,
                    end_idx=i,
                    role=role,
                    company=company,
                    date_range=date_range
                )
                in_responsibilities = False
                continue
            
            # Check if we're entering a responsibilities section
            if self._is_responsibilities_heading(text):
                in_responsibilities = True
                continue
            
            # Collect bullet points for current project
            if current_project and (in_responsibilities or self._is_bullet_point(text, para)):
                current_project.bullet_points.append(text)
                current_project.end_idx = i
        
        # Add the last project if exists
        if current_project:
            projects.append(current_project.to_dict())
        
        return projects[:self.config.get("max_projects_enhanced", 3)]
    
    def _is_potential_project_heading(self, text: str, para: Paragraph) -> bool:
        """
        Determine if a paragraph is likely a project/job heading.
        
        Args:
            text: Paragraph text
            para: Paragraph object for formatting analysis
            
        Returns:
            True if likely a project heading
        """
        text_lower = text.lower()
        
        # Skip excluded sections
        if any(keyword in text_lower for keyword in self.config["project_exclude_keywords"]):
            return False
        
        # Check for company | date format
        if self._looks_like_company_date_format(text):
            return True
        
        # Check for job title patterns
        if any(keyword in text_lower for keyword in self.config["job_title_keywords"]):
            return True
        
        # Check formatting cues (bold, larger font, etc.)
        if self._has_heading_formatting(para):
            return True
        
        # Check for project keywords
        if any(keyword in text_lower for keyword in ["project", "experience", "work"]):
            word_count = len(text.split())
            if word_count <= 10:  # Likely a heading if short
                return True
        
        return False
    
    def _looks_like_company_date_format(self, text: str) -> bool:
        """Check if text matches 'Company | Date' format."""
        if '|' not in text:
            return False
        
        parts = [p.strip() for p in text.split('|')]
        if len(parts) != 2:
            return False
        
        # Check if second part looks like a date range
        date_part = parts[1].strip()
        date_indicators = ['-', '–', '—', 'to', 'present', '20', '19']
        return any(indicator in date_part.lower() for indicator in date_indicators)
    
    def _parse_project_header(self, text: str) -> Tuple[str, str, str]:
        """
        Parse project header into role, company, and date range.
        
        Args:
            text: Header text to parse
            
        Returns:
            Tuple of (role, company, date_range)
        """
        # Handle company | date format
        if '|' in text:
            parts = [p.strip() for p in text.split('|')]
            if len(parts) >= 2:
                date_range = parts[-1].strip()
                company_role = '|'.join(parts[:-1]).strip()
                
                # Try to split company and role if comma separated
                if ',' in company_role:
                    role, company = company_role.split(',', 1)
                    return role.strip(), company.strip(), date_range
                
                return company_role, "", date_range
        
        # Try to detect role vs company based on keywords
        text_lower = text.lower()
        if any(keyword in text_lower for keyword in self.config["job_title_keywords"]):
            return text, "", ""
        
        # Default: treat entire text as role
        return text, "", ""
    
    def _is_responsibilities_heading(self, text: str) -> bool:
        """Check if text is a responsibilities/duties heading."""
        text_lower = text.lower().strip()
        responsibilities_keywords = [
            "responsibilities", "key responsibilities", "duties", "tasks", 
            "achievements", "accomplishments", "role", "key activities"
        ]
        
        return any(text_lower.startswith(keyword) or text_lower == keyword 
                  for keyword in responsibilities_keywords)
    
    def _is_bullet_point(self, text: str, para: Paragraph) -> bool:
        """
        Check if paragraph contains a bullet point.
        
        Args:
            text: Paragraph text
            para: Paragraph object
            
        Returns:
            True if paragraph is a bullet point
        """
        text = text.strip()
        
        # Check for bullet markers at start
        bullet_markers = self.config["bullet_markers"] + ['◦', '▪', '▫', '‣']
        if any(text.startswith(marker) for marker in bullet_markers):
            return True
        
        # Check for numbered lists
        if re.match(r'^\d+[\.\)]\s', text):
            return True
        
        # Check for Word's built-in list formatting
        if self._has_list_formatting(para):
            return True
        
        # Check if paragraph has indentation (common for bullet points)
        if para.paragraph_format.left_indent and para.paragraph_format.left_indent.pt > 0:
            return True
        
        return False
    
    def _has_heading_formatting(self, para: Paragraph) -> bool:
        """Check if paragraph has heading-like formatting."""
        if not para.runs:
            return False
        
        first_run = para.runs[0]
        
        # Check for bold text
        if first_run.bold:
            return True
        
        # Check for larger font size
        if first_run.font.size and first_run.font.size.pt > 12:
            return True
        
        # Check for different font color
        if first_run.font.color and first_run.font.color.rgb:
            return True
        
        return False
    
    def _has_list_formatting(self, para: Paragraph) -> bool:
        """Check if paragraph has Word's built-in list formatting."""
        try:
            # Check for numbering properties in paragraph XML
            p_xml = para._element.xml
            return 'w:numPr' in p_xml or 'w:numId' in p_xml
        except:
            return False
    
    def add_points_to_project(self, doc: Document, project: Dict[str, Any], points: List[Dict[str, Any]]) -> int:
        """
        Add bullet points to a project while preserving formatting.
        
        Args:
            doc: Word document
            project: Project dictionary with position information
            points: List of bullet points to add
            
        Returns:
            Number of points successfully added
        """
        if not points:
            return 0
        
        # Find insertion point (after the last bullet point of the project)
        insert_idx = project.get("end_idx", project["start_idx"]) + 1
        
        # Get bullet formatting from existing document
        bullet_formatting = self._extract_bullet_formatting(doc)
        
        added_count = 0
        
        # Add points in reverse order to maintain correct positioning
        for point in reversed(points):
            if not point or "text" not in point:
                continue
            
            try:
                # Create new paragraph
                new_para = doc.add_paragraph()
                
                # Apply bullet formatting
                self._apply_bullet_formatting(new_para, bullet_formatting, point["text"])
                
                # Move paragraph to correct position
                self._move_paragraph(doc, new_para, insert_idx)
                
                added_count += 1
            except Exception as e:
                print(f"Error adding bullet point: {e}")
                continue
        
        return added_count
    
    def _extract_bullet_formatting(self, doc: Document) -> BulletFormatting:
        """
        Extract bullet point formatting from existing document.
        
        Args:
            doc: Word document to analyze
            
        Returns:
            BulletFormatting object with extracted formatting
        """
        formatting = BulletFormatting()
        
        # Find first bullet point in document
        for para in doc.paragraphs:
            if self._is_bullet_point(para.text, para):
                if para.runs:
                    first_run = para.runs[0]
                    
                    # Extract formatting properties
                    if first_run.font.name:
                        formatting.font_name = first_run.font.name
                    if first_run.font.size:
                        formatting.font_size = first_run.font.size
                    if first_run.font.color and first_run.font.color.rgb:
                        formatting.font_color = first_run.font.color.rgb
                    
                    formatting.bold = first_run.bold or False
                    formatting.italic = first_run.italic or False
                    formatting.underline = first_run.underline or False
                
                # Extract paragraph formatting
                if para.paragraph_format.left_indent:
                    formatting.indent = para.paragraph_format.left_indent
                if para.paragraph_format.alignment:
                    formatting.alignment = para.paragraph_format.alignment
                if para.paragraph_format.space_before:
                    formatting.spacing_before = para.paragraph_format.space_before
                if para.paragraph_format.space_after:
                    formatting.spacing_after = para.paragraph_format.space_after
                
                # Detect bullet marker
                text = para.text.strip()
                for marker in self.config["bullet_markers"]:
                    if text.startswith(marker):
                        formatting.marker = marker
                        break
                
                break
        
        return formatting
    
    def _apply_bullet_formatting(self, para: Paragraph, formatting: BulletFormatting, text: str):
        """
        Apply formatting to a new bullet point paragraph.
        
        Args:
            para: Paragraph to format
            formatting: Formatting to apply
            text: Text content for the bullet point
        """
        # Add bullet marker and text
        bullet_text = f"{formatting.marker} {text}"
        run = para.add_run(bullet_text)
        
        # Apply font formatting
        if formatting.font_name:
            run.font.name = formatting.font_name
        if formatting.font_size:
            run.font.size = formatting.font_size
        if formatting.font_color:
            run.font.color.rgb = formatting.font_color
        
        run.font.bold = formatting.bold
        run.font.italic = formatting.italic
        run.font.underline = formatting.underline
        
        # Apply paragraph formatting
        if formatting.indent:
            para.paragraph_format.left_indent = formatting.indent
        if formatting.alignment:
            para.paragraph_format.alignment = formatting.alignment
        if formatting.spacing_before:
            para.paragraph_format.space_before = formatting.spacing_before
        if formatting.spacing_after:
            para.paragraph_format.space_after = formatting.spacing_after
    
    def _move_paragraph(self, doc: Document, para: Paragraph, insert_idx: int):
        """
        Move paragraph to specific position in document.
        
        Args:
            doc: Word document
            para: Paragraph to move
            insert_idx: Target index position
        """
        try:
            # Get paragraph element
            para_element = para._element
            
            # Remove from current position
            para_element.getparent().remove(para_element)
            
            # Insert at new position
            if insert_idx < len(doc.paragraphs):
                target_para = doc.paragraphs[insert_idx]
                target_para._element.addprevious(para_element)
            else:
                # Add at end
                doc._body._element.append(para_element)
        except Exception as e:
            print(f"Warning: Could not move paragraph to position {insert_idx}: {e}")
    
    def get_document_statistics(self, doc: Document) -> Dict[str, Any]:
        """
        Get statistics about the document structure.
        
        Args:
            doc: Word document to analyze
            
        Returns:
            Dictionary with document statistics
        """
        stats = {
            "total_paragraphs": len(doc.paragraphs),
            "total_words": 0,
            "bullet_points": 0,
            "potential_projects": 0,
            "responsibilities_sections": 0
        }
        
        for para in doc.paragraphs:
            text = para.text.strip()
            if text:
                stats["total_words"] += len(text.split())
                
                if self._is_bullet_point(text, para):
                    stats["bullet_points"] += 1
                
                if self._is_potential_project_heading(text, para):
                    stats["potential_projects"] += 1
                
                if self._is_responsibilities_heading(text):
                    stats["responsibilities_sections"] += 1
        
        return stats
    
    def validate_document_structure(self, doc: Document) -> Dict[str, Any]:
        """
        Validate document structure for processing compatibility.
        
        Args:
            doc: Word document to validate
            
        Returns:
            Validation results with recommendations
        """
        stats = self.get_document_statistics(doc)
        
        issues = []
        warnings = []
        recommendations = []
        
        # Check for minimum content
        if stats["total_paragraphs"] < 5:
            issues.append("Document appears to be too short for processing")
        
        if stats["total_words"] < 50:
            issues.append("Document has insufficient content")
        
        # Check for project structure
        if stats["potential_projects"] == 0:
            warnings.append("No clear project headings detected")
            recommendations.append("Ensure project sections have clear headings")
        
        if stats["bullet_points"] == 0:
            warnings.append("No bullet points found in document")
            recommendations.append("Add bullet points describing your responsibilities")
        
        if stats["responsibilities_sections"] == 0:
            warnings.append("No 'Responsibilities' sections found")
            recommendations.append("Add 'Responsibilities:' headings to organize content")
        
        return {
            "valid": len(issues) == 0,
            "statistics": stats,
            "issues": issues,
            "warnings": warnings,
            "recommendations": recommendations,
            "processable": stats["potential_projects"] > 0 or stats["bullet_points"] > 0
        }
