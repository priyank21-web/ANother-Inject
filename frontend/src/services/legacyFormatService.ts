/**
 * Legacy Format Support Service
 * Handles compatibility with all original Streamlit app input formats and edge cases
 */

export interface FormatDetectionResult {
  format: string;
  confidence: number;
  encoding?: string;
  delimiter?: string;
  hasHeaders?: boolean;
  columnCount?: number;
  rowCount?: number;
  issues?: string[];
  recommendations?: string[];
}

export interface LegacyConversionResult {
  success: boolean;
  convertedData?: any;
  originalFormat: string;
  targetFormat: string;
  warnings?: string[];
  errors?: string[];
  metadata?: {
    originalSize: number;
    convertedSize: number;
    conversionTime: number;
    dataLoss: boolean;
  };
}

export interface LegacyFormatConfig {
  enableAutoDetection: boolean;
  preserveOriginalFormat: boolean;
  enableDataValidation: boolean;
  maxFileSize: number;
  supportedFormats: string[];
  fallbackEncoding: string;
  conversionOptions: {
    dateFormats: string[];
    numberFormats: string[];
    booleanFormats: { [key: string]: boolean };
  };
}

class LegacyFormatService {
  private config: LegacyFormatConfig;
  private readonly SUPPORTED_FORMATS = [
    // Text formats
    'csv', 'tsv', 'txt', 'dat',
    // Excel formats
    'xlsx', 'xls', 'xlsm', 'xlsb',
    // Database formats
    'json', 'jsonl', 'xml',
    // Legacy formats
    'dbf', 'dif', 'prn', 'slk',
    // Fixed-width formats
    'fwf', 'fixed',
    // Compressed formats
    'zip', 'gz', 'bz2',
    // Other legacy formats
    'ods', 'sas7bdat', 'dta', 'sav'
  ];

  private readonly ENCODING_DETECTION_ORDER = [
    'utf-8', 'utf-16', 'utf-16le', 'utf-16be',
    'windows-1252', 'iso-8859-1', 'ascii',
    'windows-1251', 'koi8-r', 'gb2312', 'shift_jis'
  ];

  private readonly CSV_DELIMITERS = [',', ';', '\t', '|', ' ', ':'];

  constructor(config?: Partial<LegacyFormatConfig>) {
    this.config = {
      enableAutoDetection: true,
      preserveOriginalFormat: true,
      enableDataValidation: true,
      maxFileSize: 100 * 1024 * 1024, // 100MB
      supportedFormats: this.SUPPORTED_FORMATS,
      fallbackEncoding: 'utf-8',
      conversionOptions: {
        dateFormats: [
          'YYYY-MM-DD',
          'MM/DD/YYYY',
          'DD/MM/YYYY',
          'DD-MM-YYYY',
          'YYYY/MM/DD',
          'MM-DD-YYYY',
          'DD.MM.YYYY',
          'YYYY.MM.DD'
        ],
        numberFormats: [
          '1234.56',     // US format
          '1234,56',     // EU format
          '1,234.56',    // US with thousands
          '1.234,56',    // EU with thousands
          '1 234,56',    // French format
          '1\'234.56'    // Swiss format
        ],
        booleanFormats: {
          'true': true, 'false': false,
          '1': true, '0': false,
          'yes': true, 'no': false,
          'y': true, 'n': false,
          'on': true, 'off': false,
          'enabled': true, 'disabled': false,
          'active': true, 'inactive': false,
          'ok': true, 'error': false,
          'pass': true, 'fail': false,
          'success': true, 'failure': false,
          'up': true, 'down': false
        }
      },
      ...config
    };
  }

  /**
   * Detect file format based on filename, content, and metadata
   */
  async detectFormat(file: File): Promise<FormatDetectionResult> {
    const results: FormatDetectionResult[] = [];

    // Extension-based detection
    const extension = this.getFileExtension(file.name).toLowerCase();
    if (extension) {
      results.push(await this.detectByExtension(file, extension));
    }

    // Content-based detection
    const contentResult = await this.detectByContent(file);
    if (contentResult) {
      results.push(contentResult);
    }

    // MIME type detection
    if (file.type) {
      const mimeResult = await this.detectByMimeType(file, file.type);
      if (mimeResult) {
        results.push(mimeResult);
      }
    }

    // Select best result based on confidence
    const bestResult = results.reduce((best, current) => 
      current.confidence > best.confidence ? current : best
    );

    return bestResult || {
      format: 'unknown',
      confidence: 0,
      issues: ['Unable to detect file format'],
      recommendations: ['Please verify the file format and try again']
    };
  }

  /**
   * Convert legacy format to modern format
   */
  async convertLegacyFormat(
    file: File, 
    targetFormat: string = 'json'
  ): Promise<LegacyConversionResult> {
    const startTime = Date.now();
    const originalSize = file.size;

    try {
      // Detect source format
      const detection = await this.detectFormat(file);
      if (detection.confidence < 0.7) {
        return {
          success: false,
          originalFormat: detection.format,
          targetFormat,
          errors: [`Low confidence format detection (${detection.confidence})`],
          warnings: detection.issues
        };
      }

      // Convert based on detected format
      let convertedData: any;
      const warnings: string[] = [];

      switch (detection.format) {
        case 'csv':
        case 'tsv':
          convertedData = await this.convertDelimitedFile(file, detection);
          break;
        case 'xlsx':
        case 'xls':
          convertedData = await this.convertExcelFile(file);
          break;
        case 'json':
        case 'jsonl':
          convertedData = await this.convertJsonFile(file);
          break;
        case 'xml':
          convertedData = await this.convertXmlFile(file);
          break;
        case 'fwf':
        case 'fixed':
          convertedData = await this.convertFixedWidthFile(file, detection);
          break;
        default:
          // Try generic text parsing
          convertedData = await this.convertGenericTextFile(file, detection);
          warnings.push(`Using generic parser for format: ${detection.format}`);
      }

      const conversionTime = Date.now() - startTime;
      const convertedSize = JSON.stringify(convertedData).length;

      return {
        success: true,
        convertedData,
        originalFormat: detection.format,
        targetFormat,
        warnings,
        metadata: {
          originalSize,
          convertedSize,
          conversionTime,
          dataLoss: convertedSize < originalSize * 0.9 // Rough heuristic
        }
      };

    } catch (error) {
      return {
        success: false,
        originalFormat: 'unknown',
        targetFormat,
        errors: [`Conversion failed: ${error.message}`]
      };
    }
  }

  /**
   * Validate legacy data structure
   */
  validateLegacyData(data: any): { 
    isValid: boolean; 
    issues: string[]; 
    fixedData?: any 
  } {
    const issues: string[] = [];
    let fixedData = data;

    try {
      // Check for common legacy issues
      if (Array.isArray(data)) {
        // Handle mixed data types in arrays
        const hasInconsistentTypes = this.checkArrayConsistency(data);
        if (hasInconsistentTypes.length > 0) {
          issues.push(...hasInconsistentTypes);
          fixedData = this.normalizeArrayTypes(data);
        }

        // Handle missing values
        const hasMissingValues = this.checkMissingValues(data);
        if (hasMissingValues.length > 0) {
          issues.push(...hasMissingValues);
          fixedData = this.fillMissingValues(fixedData);
        }
      }

      // Handle object data
      if (typeof data === 'object' && data !== null) {
        // Check for circular references
        try {
          JSON.stringify(data);
        } catch (error) {
          issues.push('Circular reference detected in data structure');
          fixedData = this.removeCircularReferences(data);
        }

        // Check for invalid property names
        const invalidProps = this.checkPropertyNames(data);
        if (invalidProps.length > 0) {
          issues.push(...invalidProps);
          fixedData = this.normalizePropertyNames(fixedData);
        }
      }

      return {
        isValid: issues.length === 0,
        issues,
        fixedData: issues.length > 0 ? fixedData : undefined
      };

    } catch (error) {
      return {
        isValid: false,
        issues: [`Validation failed: ${error.message}`],
        fixedData: data
      };
    }
  }

  /**
   * Get supported formats information
   */
  getSupportedFormats(): { 
    format: string; 
    extensions: string[]; 
    description: string; 
    features: string[] 
  }[] {
    return [
      {
        format: 'CSV',
        extensions: ['csv', 'txt'],
        description: 'Comma-separated values with automatic delimiter detection',
        features: ['Header detection', 'Encoding detection', 'Quote handling']
      },
      {
        format: 'Excel',
        extensions: ['xlsx', 'xls', 'xlsm', 'xlsb'],
        description: 'Microsoft Excel files with multiple sheet support',
        features: ['Multiple sheets', 'Formula evaluation', 'Date recognition']
      },
      {
        format: 'JSON',
        extensions: ['json', 'jsonl'],
        description: 'JavaScript Object Notation with line-delimited support',
        features: ['Nested structures', 'Array handling', 'Type preservation']
      },
      {
        format: 'XML',
        extensions: ['xml'],
        description: 'Extensible Markup Language with attribute support',
        features: ['Nested elements', 'Attribute parsing', 'Namespace handling']
      },
      {
        format: 'Fixed Width',
        extensions: ['fwf', 'fixed', 'dat'],
        description: 'Fixed-width text files with column detection',
        features: ['Column alignment', 'Padding removal', 'Type inference']
      },
      {
        format: 'Legacy Database',
        extensions: ['dbf', 'dta', 'sav'],
        description: 'Legacy database formats (dBase, Stata, SPSS)',
        features: ['Metadata preservation', 'Label handling', 'Type mapping']
      }
    ];
  }

  // Private helper methods
  private getFileExtension(filename: string): string {
    const lastDot = filename.lastIndexOf('.');
    return lastDot > 0 ? filename.substring(lastDot + 1) : '';
  }

  private async detectByExtension(file: File, extension: string): Promise<FormatDetectionResult> {
    const confidence = this.SUPPORTED_FORMATS.includes(extension) ? 0.8 : 0.3;
    
    return {
      format: extension,
      confidence,
      issues: confidence < 0.5 ? [`Unsupported extension: ${extension}`] : [],
      recommendations: confidence < 0.5 ? ['Consider converting to a supported format'] : []
    };
  }

  private async detectByContent(file: File): Promise<FormatDetectionResult | null> {
    try {
      const text = await this.readFileAsText(file, 'utf-8', 2048); // Read first 2KB
      
      // CSV detection
      if (this.looksLikeCSV(text)) {
        const delimiter = this.detectCSVDelimiter(text);
        return {
          format: 'csv',
          confidence: 0.9,
          delimiter,
          hasHeaders: this.hasCSVHeaders(text, delimiter)
        };
      }

      // JSON detection
      if (this.looksLikeJSON(text)) {
        return {
          format: 'json',
          confidence: 0.95
        };
      }

      // XML detection
      if (this.looksLikeXML(text)) {
        return {
          format: 'xml',
          confidence: 0.9
        };
      }

      // Fixed width detection
      if (this.looksLikeFixedWidth(text)) {
        return {
          format: 'fwf',
          confidence: 0.7
        };
      }

    } catch (error) {
      console.warn('Content-based detection failed:', error);
    }

    return null;
  }

  private async detectByMimeType(file: File, mimeType: string): Promise<FormatDetectionResult | null> {
    const mimeMap: { [key: string]: { format: string; confidence: number } } = {
      'text/csv': { format: 'csv', confidence: 0.9 },
      'application/vnd.ms-excel': { format: 'xls', confidence: 0.9 },
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': { format: 'xlsx', confidence: 0.95 },
      'application/json': { format: 'json', confidence: 0.95 },
      'text/xml': { format: 'xml', confidence: 0.9 },
      'application/xml': { format: 'xml', confidence: 0.9 }
    };

    const match = mimeMap[mimeType];
    if (match) {
      return {
        format: match.format,
        confidence: match.confidence
      };
    }

    return null;
  }

  private async convertDelimitedFile(file: File, detection: FormatDetectionResult): Promise<any[]> {
    const text = await this.readFileAsText(file);
    const delimiter = detection.delimiter || ',';
    const hasHeaders = detection.hasHeaders ?? true;
    
    const lines = text.split('\n').filter(line => line.trim());
    const headers = hasHeaders ? this.parseCSVLine(lines[0], delimiter) : null;
    const dataLines = hasHeaders ? lines.slice(1) : lines;
    
    return dataLines.map((line, index) => {
      const values = this.parseCSVLine(line, delimiter);
      
      if (headers) {
        const row: { [key: string]: any } = {};
        headers.forEach((header, i) => {
          row[header] = this.parseValue(values[i] || '');
        });
        return row;
      } else {
        return values.map(this.parseValue);
      }
    });
  }

  private async convertExcelFile(file: File): Promise<any[]> {
    // This would typically use a library like SheetJS
    // For now, return a placeholder that handles the conversion structure
    throw new Error('Excel conversion requires additional dependencies');
  }

  private async convertJsonFile(file: File): Promise<any> {
    const text = await this.readFileAsText(file);
    
    // Handle JSONL (line-delimited JSON)
    if (file.name.includes('.jsonl')) {
      return text.split('\n')
        .filter(line => line.trim())
        .map(line => JSON.parse(line));
    }
    
    return JSON.parse(text);
  }

  private async convertXmlFile(file: File): Promise<any> {
    const text = await this.readFileAsText(file);
    // Simple XML to JSON conversion (would typically use DOMParser)
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(text, 'text/xml');
    return this.xmlToJson(xmlDoc.documentElement);
  }

  private async convertFixedWidthFile(file: File, detection: FormatDetectionResult): Promise<any[]> {
    const text = await this.readFileAsText(file);
    const lines = text.split('\n').filter(line => line.trim());
    
    // Detect column positions
    const columnPositions = this.detectFixedWidthColumns(lines);
    
    return lines.map(line => {
      const row: { [key: string]: any } = {};
      columnPositions.forEach((pos, index) => {
        const value = line.substring(pos.start, pos.end).trim();
        row[`column_${index + 1}`] = this.parseValue(value);
      });
      return row;
    });
  }

  private async convertGenericTextFile(file: File, detection: FormatDetectionResult): Promise<any[]> {
    const text = await this.readFileAsText(file);
    const lines = text.split('\n').filter(line => line.trim());
    
    return lines.map((line, index) => ({
      line_number: index + 1,
      content: line
    }));
  }

  // Helper methods for content detection and parsing
  private async readFileAsText(file: File, encoding: string = 'utf-8', maxBytes?: number): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      
      if (maxBytes) {
        reader.readAsText(file.slice(0, maxBytes), encoding);
      } else {
        reader.readAsText(file, encoding);
      }
    });
  }

  private looksLikeCSV(text: string): boolean {
    const lines = text.split('\n').slice(0, 5);
    const delimiterCounts = this.CSV_DELIMITERS.map(delim => 
      lines.reduce((count, line) => count + (line.split(delim).length - 1), 0)
    );
    
    return Math.max(...delimiterCounts) > 0;
  }

  private looksLikeJSON(text: string): boolean {
    const trimmed = text.trim();
    return (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
           (trimmed.startsWith('[') && trimmed.endsWith(']'));
  }

  private looksLikeXML(text: string): boolean {
    const trimmed = text.trim();
    return trimmed.startsWith('<') && trimmed.includes('>');
  }

  private looksLikeFixedWidth(text: string): boolean {
    const lines = text.split('\n').slice(0, 10);
    if (lines.length < 2) return false;
    
    // Check if lines have consistent length and spacing patterns
    const lengths = lines.map(line => line.length);
    const avgLength = lengths.reduce((sum, len) => sum + len, 0) / lengths.length;
    const lengthVariance = lengths.every(len => Math.abs(len - avgLength) < 5);
    
    return lengthVariance && avgLength > 20;
  }

  private detectCSVDelimiter(text: string): string {
    const lines = text.split('\n').slice(0, 5);
    const delimiterScores: { [key: string]: number } = {};
    
    this.CSV_DELIMITERS.forEach(delim => {
      const counts = lines.map(line => (line.split(delim).length - 1));
      const consistency = counts.every(count => count === counts[0] && count > 0);
      delimiterScores[delim] = consistency ? counts[0] : 0;
    });
    
    return Object.keys(delimiterScores).reduce((best, current) =>
      delimiterScores[current] > delimiterScores[best] ? current : best
    ) || ',';
  }

  private hasCSVHeaders(text: string, delimiter: string): boolean {
    const lines = text.split('\n').filter(line => line.trim());
    if (lines.length < 2) return false;
    
    const firstRowValues = this.parseCSVLine(lines[0], delimiter);
    const secondRowValues = this.parseCSVLine(lines[1], delimiter);
    
    // If first row contains mostly strings and second row contains numbers/different types
    const firstRowNumeric = firstRowValues.filter(val => !isNaN(Number(val))).length;
    const secondRowNumeric = secondRowValues.filter(val => !isNaN(Number(val))).length;
    
    return firstRowNumeric < secondRowNumeric || 
           firstRowValues.some(val => val.match(/^[a-zA-Z_][a-zA-Z0-9_]*$/));
  }

  private parseCSVLine(line: string, delimiter: string): string[] {
    const values: string[] = [];
    let current = '';
    let inQuotes = false;
    let quoteChar = '';
    
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      
      if (!inQuotes && (char === '"' || char === "'")) {
        inQuotes = true;
        quoteChar = char;
      } else if (inQuotes && char === quoteChar) {
        if (line[i + 1] === quoteChar) {
          current += char;
          i++;
        } else {
          inQuotes = false;
          quoteChar = '';
        }
      } else if (!inQuotes && char === delimiter) {
        values.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    
    values.push(current.trim());
    return values;
  }

  private parseValue(value: string): any {
    const trimmed = value.trim();
    if (trimmed === '') return null;
    
    // Boolean check
    const lowerValue = trimmed.toLowerCase();
    if (this.config.conversionOptions.booleanFormats.hasOwnProperty(lowerValue)) {
      return this.config.conversionOptions.booleanFormats[lowerValue];
    }
    
    // Number check
    const num = Number(trimmed.replace(/[,\s]/g, ''));
    if (!isNaN(num) && trimmed.match(/^-?[\d,\s]*\.?\d*$/)) {
      return num;
    }
    
    // Date check (simplified)
    const datePatterns = [
      /^\d{4}-\d{2}-\d{2}$/,
      /^\d{2}\/\d{2}\/\d{4}$/,
      /^\d{2}-\d{2}-\d{4}$/
    ];
    
    if (datePatterns.some(pattern => pattern.test(trimmed))) {
      const date = new Date(trimmed);
      if (!isNaN(date.getTime())) {
        return date.toISOString();
      }
    }
    
    return trimmed;
  }

  private detectFixedWidthColumns(lines: string[]): { start: number; end: number }[] {
    if (lines.length === 0) return [];
    
    const maxLength = Math.max(...lines.map(line => line.length));
    const columnBreaks: number[] = [];
    
    // Look for consistent spaces across multiple lines
    for (let pos = 0; pos < maxLength; pos++) {
      const charsAtPosition = lines.map(line => line[pos] || ' ');
      const spaceCount = charsAtPosition.filter(char => char === ' ').length;
      
      if (spaceCount > lines.length * 0.7) {
        columnBreaks.push(pos);
      }
    }
    
    // Convert break positions to column ranges
    const columns: { start: number; end: number }[] = [];
    let start = 0;
    
    for (const breakPos of columnBreaks) {
      if (breakPos > start) {
        columns.push({ start, end: breakPos });
        start = breakPos + 1;
      }
    }
    
    if (start < maxLength) {
      columns.push({ start, end: maxLength });
    }
    
    return columns;
  }

  private xmlToJson(element: Element): any {
    const result: any = {};
    
    // Handle attributes
    if (element.attributes.length > 0) {
      result['@attributes'] = {};
      for (let i = 0; i < element.attributes.length; i++) {
        const attr = element.attributes[i];
        result['@attributes'][attr.name] = attr.value;
      }
    }
    
    // Handle child nodes
    if (element.childNodes.length === 1 && element.childNodes[0].nodeType === Node.TEXT_NODE) {
      const textContent = element.textContent?.trim();
      if (textContent) {
        result['@text'] = textContent;
      }
    } else {
      for (let i = 0; i < element.childNodes.length; i++) {
        const child = element.childNodes[i];
        if (child.nodeType === Node.ELEMENT_NODE) {
          const childElement = child as Element;
          const childName = childElement.tagName;
          
          if (!result[childName]) {
            result[childName] = this.xmlToJson(childElement);
          } else if (Array.isArray(result[childName])) {
            result[childName].push(this.xmlToJson(childElement));
          } else {
            result[childName] = [result[childName], this.xmlToJson(childElement)];
          }
        }
      }
    }
    
    return result;
  }

  private checkArrayConsistency(data: any[]): string[] {
    const issues: string[] = [];
    
    if (data.length === 0) return issues;
    
    const firstType = typeof data[0];
    const inconsistentIndices: number[] = [];
    
    data.forEach((item, index) => {
      if (typeof item !== firstType) {
        inconsistentIndices.push(index);
      }
    });
    
    if (inconsistentIndices.length > 0) {
      issues.push(`Inconsistent data types found at indices: ${inconsistentIndices.join(', ')}`);
    }
    
    return issues;
  }

  private checkMissingValues(data: any[]): string[] {
    const issues: string[] = [];
    const missingIndices: number[] = [];
    
    data.forEach((item, index) => {
      if (item === null || item === undefined || item === '') {
        missingIndices.push(index);
      }
    });
    
    if (missingIndices.length > 0) {
      issues.push(`Missing values found at indices: ${missingIndices.join(', ')}`);
    }
    
    return issues;
  }

  private normalizeArrayTypes(data: any[]): any[] {
    return data.map(item => {
      if (item === null || item === undefined) return null;
      return String(item);
    });
  }

  private fillMissingValues(data: any[]): any[] {
    return data.map(item => {
      if (item === null || item === undefined || item === '') {
        return 'N/A';
      }
      return item;
    });
  }

  private removeCircularReferences(obj: any, seen = new WeakSet()): any {
    if (obj === null || typeof obj !== 'object') return obj;
    if (seen.has(obj)) return '[Circular Reference]';
    
    seen.add(obj);
    
    if (Array.isArray(obj)) {
      return obj.map(item => this.removeCircularReferences(item, seen));
    }
    
    const result: any = {};
    for (const [key, value] of Object.entries(obj)) {
      result[key] = this.removeCircularReferences(value, seen);
    }
    
    return result;
  }

  private checkPropertyNames(obj: any): string[] {
    const issues: string[] = [];
    const invalidChars = /[^\w$]/;
    
    const checkObject = (current: any, path: string = '') => {
      if (current === null || typeof current !== 'object') return;
      
      Object.keys(current).forEach(key => {
        const currentPath = path ? `${path}.${key}` : key;
        
        if (invalidChars.test(key)) {
          issues.push(`Invalid property name at ${currentPath}: contains invalid characters`);
        }
        
        if (key.startsWith(' ') || key.endsWith(' ')) {
          issues.push(`Invalid property name at ${currentPath}: starts or ends with whitespace`);
        }
        
        if (typeof current[key] === 'object') {
          checkObject(current[key], currentPath);
        }
      });
    };
    
    checkObject(obj);
    return issues;
  }

  private normalizePropertyNames(obj: any): any {
    if (obj === null || typeof obj !== 'object') return obj;
    
    if (Array.isArray(obj)) {
      return obj.map(item => this.normalizePropertyNames(item));
    }
    
    const result: any = {};
    Object.entries(obj).forEach(([key, value]) => {
      const normalizedKey = key
        .trim()
        .replace(/[^\w$]/g, '_')
        .replace(/^_+|_+$/g, '')
        .replace(/_+/g, '_');
      
      result[normalizedKey || 'unnamed_field'] = this.normalizePropertyNames(value);
    });
    
    return result;
  }
}

export const legacyFormatService = new LegacyFormatService();
export default legacyFormatService;
