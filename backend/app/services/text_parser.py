"""
Text parsing service - migrated and enhanced from original Streamlit app.
"""
import re
from typing import Dict, List, Tuple, Any, Optional
from app.core.config import DOC_PROCESSING_CONFIG


class TechStackParser:
    """Parser for extracting tech stacks and bullet points from different input formats."""
    
    def __init__(self):
        self.tech_exclude_words = DOC_PROCESSING_CONFIG["tech_exclude_words"]
    
    def parse_tech_stacks_from_dict(self, tech_data: Dict[str, Any]) -> Dict[str, List[str]]:
        """
        Parse tech stacks from dictionary input.
        
        Args:
            tech_data: Dictionary with tech stack names as keys and points as values
            
        Returns:
            Dictionary mapping tech stack names to lists of bullet points
        """
        if not tech_data:
            return {}
        
        result = {}
        for tech_name, points in tech_data.items():
            if isinstance(points, list):
                result[tech_name] = [p.strip() for p in points if p.strip()]
            elif isinstance(points, str):
                # Split by bullet points or line breaks
                bullet_points = re.split(r'[•\*\-]|\n', points)
                cleaned_points = [p.strip() for p in bullet_points if p.strip()]
                result[tech_name] = cleaned_points
        
        return result
    
    def parse_new_format(self, text: str) -> Tuple[List[str], List[str]]:
        """
        Parse the new block format:
        TechName1
        bulletPoint1
        bulletPoint2
        
        TechName2
        bulletPoint1
        bulletPoint2
        
        Args:
            text: Input text to parse
            
        Returns:
            Tuple of (selected_points, tech_stacks_used)
        """
        lines = text.strip().split('\n')
        tech_stacks_used = []
        selected_points = []
        current_tech = None
        
        # Split input into blocks separated by blank lines
        blocks = []
        current_block = []
        
        for line in lines:
            line = line.strip()
            if not line:  # Empty line - end of block
                if current_block:
                    blocks.append(current_block)
                    current_block = []
            else:
                current_block.append(line)
        
        # Add the last block if it exists
        if current_block:
            blocks.append(current_block)
        
        # Process each block
        for block in blocks:
            if not block:
                continue
                
            # First line is tech stack name, rest are bullet points
            first_line = block[0]
            
            # Heuristic to determine if this is a tech stack name vs bullet point
            if self._looks_like_tech_name(first_line):
                tech_stacks_used.append(first_line)
                # Add remaining lines as bullet points
                for line in block[1:]:
                    selected_points.append(line)
            else:
                # If first line looks like a bullet point, treat all lines as bullet points
                for line in block:
                    selected_points.append(line)
        
        return selected_points, tech_stacks_used
    
    def parse_original_format(self, text: str) -> Tuple[List[str], List[str]]:
        """
        Parse the original format: TechName: • point1 • point2
        
        Args:
            text: Input text to parse
            
        Returns:
            Tuple of (selected_points, tech_stacks_used)
        """
        techstack_pattern = r"(?P<stack>[A-Za-z0-9_+#\- ]+):\s*(?P<points>(?:• .+\n?)+)"
        matches = list(re.finditer(techstack_pattern, text))
        
        if not matches:
            return [], []
        
        selected_points = []
        tech_stacks_used = []
        
        for match in matches:
            stack = match.group("stack").strip()
            points_block = match.group("points").strip()
            points = re.findall(r"•\s*(.+)", points_block)
            selected_points.extend(points)
            tech_stacks_used.append(stack)
        
        return selected_points, tech_stacks_used
    
    def parse_tech_stacks(self, text: str) -> Tuple[List[str], List[str]]:
        """
        Try to parse both formats and return the one that works.
        
        Args:
            text: Input text to parse
            
        Returns:
            Tuple of (selected_points, tech_stacks_used)
        """
        # First try the new format
        selected_points, tech_stacks_used = self.parse_new_format(text)
        
        # If we got results, use them
        if selected_points and tech_stacks_used:
            return selected_points, tech_stacks_used
        
        # Otherwise try the original format
        return self.parse_original_format(text)
    
    def _is_bullet_point_text(self, line: str) -> bool:
        """
        Check if a line looks like a bullet point rather than a tech stack name.
        
        Args:
            line: Text line to check
            
        Returns:
            True if line looks like a bullet point
        """
        return any(line.lower().startswith(word) for word in self.tech_exclude_words)
    
    def _looks_like_tech_name(self, line: str) -> bool:
        """
        Determine if a line looks like a technology name.
        
        Args:
            line: Text line to check
            
        Returns:
            True if line looks like a technology name
        """
        line_lower = line.lower().strip()
        
        # Skip empty lines
        if not line_lower:
            return False
        
        # If it starts with action words, it's likely a bullet point
        if any(line_lower.startswith(word) for word in self.tech_exclude_words):
            return False
        
        # If it's short and doesn't contain common sentence patterns, likely a tech name
        if len(line.split()) <= 3:
            return True
            
        # If it contains common tech keywords, likely a tech name
        tech_keywords = [
            'python', 'javascript', 'java', 'react', 'node', 'aws', 'sql', 
            'html', 'css', 'git', 'docker', 'kubernetes', 'angular', 'vue', 
            'typescript', 'c++', 'c#', '.net', 'php', 'ruby', 'go', 'rust', 
            'swift', 'kotlin', 'flutter', 'django', 'flask', 'spring', 
            'laravel', 'express', 'mongodb', 'postgresql', 'redis', 'nginx'
        ]
        if any(keyword in line_lower for keyword in tech_keywords):
            return True
            
        # Default: if it's a short line without action words, treat as tech name
        return len(line.split()) <= 2


class ManualPointsParser:
    """Parser for handling manually edited points."""
    
    @staticmethod
    def parse_manual_points(text: str) -> List[str]:
        """
        Parse manually entered points (one per line).
        
        Args:
            text: Manual points text
            
        Returns:
            List of cleaned points
        """
        if not text.strip():
            return []
        
        return [
            line.strip().lstrip("-•* ") 
            for line in text.splitlines() 
            if line.strip()
        ]


class LegacyParser:
    """Parser for legacy format handling (for backward compatibility)."""
    
    @staticmethod
    def extract_points_from_legacy_format(raw_text: str) -> Tuple[List[str], List[str]]:
        """
        Extract points from legacy regex-based format.
        Used for backward compatibility in preview sections.
        
        Args:
            raw_text: Raw input text
            
        Returns:
            Tuple of (selected_points, tech_stacks_used)
        """
        techstack_pattern = r"(?P<stack>[A-Za-z0-9_+#\- ]+):\s*(?P<points>(?:• .+\n?)+)"
        matches = list(re.finditer(techstack_pattern, raw_text))
        
        if not matches:
            return [], []
        
        selected_points = []
        tech_stacks_used = []
        
        for match in matches:
            stack = match.group("stack").strip()
            points_block = match.group("points").strip()
            points = re.findall(r"•\s*(.+)", points_block)
            selected_points.extend(points)
            tech_stacks_used.append(stack)
        
        return selected_points, tech_stacks_used


def get_parser() -> TechStackParser:
    """
    Get a new instance of the tech stack parser.
    
    Returns:
        TechStackParser instance
    """
    return TechStackParser()


def parse_input_text(text: str, manual_text: str = "") -> Tuple[List[str], List[str]]:
    """
    Convenience function to parse input text with optional manual override.
    
    Args:
        text: Main input text
        manual_text: Optional manual points text (overrides parsed points)
        
    Returns:
        Tuple of (selected_points, tech_stacks_used)
    """
    try:
        parser = TechStackParser()
        selected_points, tech_stacks_used = parser.parse_tech_stacks(text)
        
        # Override with manual points if provided
        if manual_text.strip():
            manual_parser = ManualPointsParser()
            selected_points = manual_parser.parse_manual_points(manual_text)
        
        return selected_points, tech_stacks_used
    except Exception as e:
        # Return empty results on parsing error
        return [], []


def validate_tech_stacks_input(tech_stacks: Dict[str, Any]) -> Dict[str, Any]:
    """
    Validate tech stacks input and return validation results.
    
    Args:
        tech_stacks: Tech stacks dictionary to validate
        
    Returns:
        Validation results with errors and warnings
    """
    errors = []
    warnings = []
    valid_stacks = {}
    
    if not tech_stacks:
        errors.append("No tech stacks provided")
        return {
            "valid": False,
            "errors": errors,
            "warnings": warnings,
            "tech_stacks": {}
        }
    
    for tech_name, points in tech_stacks.items():
        if not tech_name or not tech_name.strip():
            errors.append("Empty tech stack name found")
            continue
            
        if not points:
            warnings.append(f"No points provided for {tech_name}")
            continue
            
        if isinstance(points, str):
            # Convert string to list
            parsed_points = re.split(r'[•\*\-]|\n', points)
            cleaned_points = [p.strip() for p in parsed_points if p.strip()]
            if cleaned_points:
                valid_stacks[tech_name] = cleaned_points
            else:
                warnings.append(f"No valid points found for {tech_name}")
        elif isinstance(points, list):
            cleaned_points = [str(p).strip() for p in points if str(p).strip()]
            if cleaned_points:
                valid_stacks[tech_name] = cleaned_points
            else:
                warnings.append(f"No valid points found for {tech_name}")
        else:
            errors.append(f"Invalid format for {tech_name}. Expected string or list.")
    
    return {
        "valid": len(valid_stacks) > 0 and len(errors) == 0,
        "errors": errors,
        "warnings": warnings,
        "tech_stacks": valid_stacks,
        "total_points": sum(len(points) for points in valid_stacks.values())
    }
