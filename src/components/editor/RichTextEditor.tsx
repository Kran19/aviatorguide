"use client"

import * as React from "react"
import { useEditor, useEditorState, EditorContent, type Editor } from '@tiptap/react'
import { BubbleMenu } from '@tiptap/react/menus'
import StarterKit from '@tiptap/starter-kit'
import { CustomImage } from './CustomImage'
import LinkExtension from '@tiptap/extension-link'
import { TextStyle } from '@tiptap/extension-text-style'
import { Color } from '@tiptap/extension-color'
import { Highlight } from '@tiptap/extension-highlight'
import TextAlign from '@tiptap/extension-text-align'
import { Table, createTable } from '@tiptap/extension-table'
import { TableRow } from '@tiptap/extension-table-row'
import { TableCell } from '@tiptap/extension-table-cell'
import { TableHeader } from '@tiptap/extension-table-header'
import { Selection, TextSelection, type EditorState } from '@tiptap/pm/state'
import type { EditorView } from '@tiptap/pm/view'
import type { Mark as ProseMirrorMark } from '@tiptap/pm/model'
import { Button } from '@/components/ui/button'
import {
  Bold,
  Italic,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  Heading5,
  Heading6,
  Pilcrow,
  ImageIcon,
  List,
  ListOrdered,
  Quote,
  Undo,
  Redo,
  Link as LinkIcon,
  Unlink,
  Highlighter,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  ChevronDown,
  Check,
  ArrowUp,
  Table2,
  Rows2,
  Columns2,
  Trash2
} from 'lucide-react'
import { toast } from 'sonner'
import { MediaLibraryModal } from './MediaLibraryModal'
import { LinkModal } from './LinkModal'
import { TableModal } from './TableModal'
import { TableContextMenu, insertParagraphAfterTable, insertParagraphBeforeTable } from './TableContextMenu'
import { TableExitPlugin } from './TableExitPlugin'
import {
  DEFAULT_TEXT_COLOR,
  isDarkOrUnreadableTextColor,
  rgbToHex,
  sanitizePastedHtml,
  stripDarkColorsFromHtmlString,
} from '@/lib/editor-color'

interface RichTextEditorProps {
  content: string
  onChange: (content: string) => void
  onImageClick?: () => void
}

/**
 * Custom TipTap Link Extension with full support for href, target, rel, and CSS classes
 */
const CustomLink = LinkExtension.extend({
  priority: 1000,
  addAttributes() {
    return {
      href: {
        default: null,
        parseHTML: (element) => element.getAttribute('href'),
        renderHTML: (attributes) => {
          if (!attributes.href) return {}
          return { href: attributes.href }
        },
      },
      target: {
        default: null,
        parseHTML: (element) => element.getAttribute('target'),
        renderHTML: (attributes) => {
          if (!attributes.target) return {}
          return { target: attributes.target }
        },
      },
      rel: {
        default: null,
        parseHTML: (element) => element.getAttribute('rel'),
        renderHTML: (attributes) => {
          if (!attributes.rel) return {}
          return { rel: attributes.rel }
        },
      },
      class: {
        default: 'text-blue-500 cursor-pointer hover:text-blue-600 transition-colors',
      },
    }
  },
})

type ColorAttributeEntry = {
  types?: string[]
  attributes?: {
    color?: {
      parseHTML?: (element: HTMLElement) => string | null | undefined
      [key: string]: unknown
    }
    [key: string]: unknown
  }
}

const CustomColor = Color.extend({
  addGlobalAttributes() {
    const parentAttributes = (this.parent?.() ?? []) as ColorAttributeEntry[]
    return parentAttributes.map((entry) => {
      const colorAttr = entry?.attributes?.color
      if (!colorAttr) return entry
      return {
        ...entry,
        attributes: {
          ...entry.attributes,
          color: {
            ...colorAttr,
            parseHTML: (element: HTMLElement) => {
              const rawColor = colorAttr.parseHTML?.(element)
              if (!rawColor || isDarkOrUnreadableTextColor(rawColor)) {
                return null
              }
              return rawColor
            },
          },
        },
      }
    })
  },
})

const applyEditorTextColor = (editor: Editor, value: string) => {
  if (value.toLowerCase() === DEFAULT_TEXT_COLOR && !editor.isActive('link')) {
    editor.chain().focus().unsetColor().run()
    return
  }
  editor.chain().focus().setColor(value).run()
}

interface EditorToolbarState {
  bold: boolean
  italic: boolean
  alignLeft: boolean
  alignCenter: boolean
  alignRight: boolean
  alignJustify: boolean
  imgLeft: boolean
  imgCenter: boolean
  imgRight: boolean
  imgJustify: boolean
  table: boolean
  link: boolean
  paragraph: boolean
  h1: boolean
  h2: boolean
  h3: boolean
  h4: boolean
  h5: boolean
  h6: boolean
  bulletList: boolean
  orderedList: boolean
  blockquote: boolean
  highlight: boolean
  textColor: string
  canUndo: boolean
  canRedo: boolean
}

const DEFAULT_TOOLBAR_STATE: EditorToolbarState = {
  bold: false,
  italic: false,
  alignLeft: false,
  alignCenter: false,
  alignRight: false,
  alignJustify: false,
  imgLeft: false,
  imgCenter: false,
  imgRight: false,
  imgJustify: false,
  table: false,
  link: false,
  paragraph: false,
  h1: false,
  h2: false,
  h3: false,
  h4: false,
  h5: false,
  h6: false,
  bulletList: false,
  orderedList: false,
  blockquote: false,
  highlight: false,
  textColor: DEFAULT_TEXT_COLOR,
  canUndo: false,
  canRedo: false,
}

const selectToolbarState = ({ editor }: { editor: Editor | null }): EditorToolbarState => {
  if (!editor) return DEFAULT_TOOLBAR_STATE
  return {
    bold: editor.isActive('bold'),
    italic: editor.isActive('italic'),
    alignLeft: editor.isActive({ textAlign: 'left' }),
    alignCenter: editor.isActive({ textAlign: 'center' }),
    alignRight: editor.isActive({ textAlign: 'right' }),
    alignJustify: editor.isActive({ textAlign: 'justify' }),
    imgLeft: editor.isActive('customImage', { textAlign: 'left' }),
    imgCenter: editor.isActive('customImage', { textAlign: 'center' }),
    imgRight: editor.isActive('customImage', { textAlign: 'right' }),
    imgJustify: editor.isActive('customImage', { textAlign: 'justify' }),
    table: editor.isActive('table'),
    link: editor.isActive('link'),
    paragraph: editor.isActive('paragraph') && !editor.isActive('heading'),
    h1: editor.isActive('heading', { level: 1 }),
    h2: editor.isActive('heading', { level: 2 }),
    h3: editor.isActive('heading', { level: 3 }),
    h4: editor.isActive('heading', { level: 4 }),
    h5: editor.isActive('heading', { level: 5 }),
    h6: editor.isActive('heading', { level: 6 }),
    bulletList: editor.isActive('bulletList'),
    orderedList: editor.isActive('orderedList'),
    blockquote: editor.isActive('blockquote'),
    highlight: editor.isActive('highlight'),
    textColor: rgbToHex(editor.getAttributes('textStyle').color),
    canUndo: editor.can().undo(),
    canRedo: editor.can().redo(),
  }
}

const BubbleMenuColorInput = ({ editor }: { editor: Editor }) => {
  const textColor =
    useEditorState({
      editor,
      selector: ({ editor: ed }) => rgbToHex(ed?.getAttributes('textStyle').color),
    }) ?? DEFAULT_TEXT_COLOR
  return (
    <input
      type="color"
      onInput={(event) => applyEditorTextColor(editor, (event.target as HTMLInputElement).value)}
      onChange={(event) => applyEditorTextColor(editor, event.target.value)}
      value={textColor}
      className="w-6 h-6 p-0 border border-border rounded cursor-pointer shrink-0 bg-transparent"
      title="Text Color"
    />
  )
}

const MenuBar = ({
  editor,
  onImageClick,
  onOpenLinkModal,
  onOpenTableModal,
}: {
  editor: Editor | null
  onImageClick?: () => void
  onOpenLinkModal: () => void
  onOpenTableModal: () => void
}) => {
  const [justifyMenuOpen, setJustifyMenuOpen] = React.useState(false)
  const justifyMenuRef = React.useRef<HTMLDivElement>(null)
  const toolbarState =
    useEditorState({
      editor,
      selector: selectToolbarState,
    }) ?? DEFAULT_TOOLBAR_STATE

  React.useEffect(() => {
    if (!justifyMenuOpen) return
    const handleClickOutside = (e: MouseEvent) => {
      if (justifyMenuRef.current && !justifyMenuRef.current.contains(e.target as Node)) {
        setJustifyMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [justifyMenuOpen])

  if (!editor) {
    return null
  }

  return (
    <div className="flex flex-wrap gap-1 p-2 border-b border-border/50 bg-muted/95 backdrop-blur z-40 sticky top-[64px] rounded-t-xl items-center shadow-sm">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().toggleBold().run()}
        className={toolbarState.bold ? 'bg-muted text-primary shadow-sm' : 'hover:bg-muted/80'}
        title="Bold"
      >
        <Bold className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().toggleItalic().run()}
        className={toolbarState.italic ? 'bg-muted text-primary shadow-sm' : 'hover:bg-muted/80'}
        title="Italic"
      >
        <Italic className="h-4 w-4" />
      </Button>

      <div className="w-px h-6 bg-border mx-1" />

      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => {
          if (editor.isActive('customImage')) {
            editor.chain().focus().updateAttributes('customImage', { textAlign: 'left', float: 'none' }).run()
          } else {
            editor.chain().focus().setTextAlign('left').run()
          }
        }}
        className={toolbarState.alignLeft || toolbarState.imgLeft ? 'bg-muted text-primary shadow-sm' : 'hover:bg-muted/80'}
        title="Align Left"
      >
        <AlignLeft className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => {
          if (editor.isActive('customImage')) {
            editor.chain().focus().updateAttributes('customImage', { textAlign: 'center', float: 'none' }).run()
          } else {
            editor.chain().focus().setTextAlign('center').run()
          }
        }}
        className={toolbarState.alignCenter || toolbarState.imgCenter ? 'bg-muted text-primary shadow-sm' : 'hover:bg-muted/80'}
        title="Align Center"
      >
        <AlignCenter className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => {
          if (editor.isActive('customImage')) {
            editor.chain().focus().updateAttributes('customImage', { textAlign: 'right', float: 'none' }).run()
          } else {
            editor.chain().focus().setTextAlign('right').run()
          }
        }}
        className={toolbarState.alignRight || toolbarState.imgRight ? 'bg-muted text-primary shadow-sm' : 'hover:bg-muted/80'}
        title="Align Right"
      >
        <AlignRight className="h-4 w-4" />
      </Button>

      {/* Justify Align Control with Word-like full document option */}
      <div ref={justifyMenuRef} className="relative inline-flex items-center">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            if (editor.isActive('customImage')) {
              editor.chain().focus().updateAttributes('customImage', { textAlign: 'justify', float: 'none' }).run()
            } else {
              editor.chain().focus().setTextAlign('justify').run()
            }
          }}
          className={`${justifyMenuOpen ? 'rounded-r-none pr-1' : ''} ${toolbarState.alignJustify || toolbarState.imgJustify ? 'bg-muted text-primary shadow-sm' : 'hover:bg-muted/80'}`}
          title="Justify Align (Ctrl+J)"
        >
          <AlignJustify className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setJustifyMenuOpen(prev => !prev)}
          className={`rounded-l-none px-1 h-8 ${justifyMenuOpen ? 'bg-muted text-primary' : 'hover:bg-muted/80'}`}
          title="Justify Options (e.g. Justify All Content)"
        >
          <ChevronDown className="h-3 w-3" />
        </Button>

        {justifyMenuOpen && (
          <div 
            className="absolute top-full left-0 mt-1 z-50 min-w-[210px] bg-popover text-popover-foreground border border-border rounded-lg shadow-xl py-1 text-xs animate-in fade-in zoom-in-95 duration-150"
            onMouseLeave={() => setJustifyMenuOpen(false)}
          >
            <button
              type="button"
              className="w-full text-left px-3 py-2 hover:bg-muted flex items-center justify-between transition-colors"
              onClick={() => {
                setJustifyMenuOpen(false)
                editor.chain().focus().setTextAlign('justify').run()
              }}
            >
              <span>Justify Selection</span>
              <kbd className="text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded border border-border/50">Ctrl+J</kbd>
            </button>
            <button
              type="button"
              className="w-full text-left px-3 py-2 hover:bg-muted flex items-center justify-between transition-colors font-medium text-primary hover:text-primary"
              onClick={() => {
                setJustifyMenuOpen(false)
                editor.chain().focus().selectAll().setTextAlign('justify').run()
                toast.success("All content justified like in Word!")
              }}
            >
              <span>Justify All Content</span>
              <span className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded font-semibold">Entire Post</span>
            </button>
          </div>
        )}
      </div>
      
      <div className="w-px h-6 bg-border mx-1" />

      {/* Table Controls */}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={onOpenTableModal}
        className={toolbarState.table ? 'bg-muted text-primary shadow-sm' : 'hover:bg-muted/80'}
        title="Insert Table (Rows & Columns)"
      >
        <Table2 className="h-4 w-4" />
      </Button>

      {/* Active Table Quick Helpers in MenuBar */}
      {toolbarState.table && (
        <div className="flex items-center gap-1 bg-primary/10 border border-primary/20 rounded-lg px-1.5 py-0.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => insertParagraphBeforeTable(editor)}
            className="h-6 px-1.5 text-[11px] hover:bg-background text-foreground font-medium gap-1"
            title="Write simple text above this table"
          >
            <Pilcrow className="h-3 w-3 text-primary" /> + Text Above
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => insertParagraphAfterTable(editor)}
            className="h-6 px-1.5 text-[11px] hover:bg-background text-foreground font-medium gap-1"
            title="Write simple text below this table"
          >
            <Pilcrow className="h-3 w-3 text-primary" /> + Text Below
          </Button>
        </div>
      )}

      <div className="w-px h-6 bg-border mx-1" />

      {/* Link Controls */}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={onOpenLinkModal}
        className={toolbarState.link ? 'bg-muted text-primary shadow-sm' : 'hover:bg-muted/80'}
        title="Insert or Edit Link (Ctrl+K)"
      >
        <LinkIcon className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().unsetLink().run()}
        disabled={!toolbarState.link}
        className="hover:bg-muted/80"
        title="Remove Link"
      >
        <Unlink className="h-4 w-4" />
      </Button>

      <div className="w-px h-6 bg-border mx-1" />

      {/* Semantic Headings & Paragraph */}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().setParagraph().run()}
        className={toolbarState.paragraph ? 'bg-muted text-primary shadow-sm' : 'hover:bg-muted/80'}
        title="Paragraph"
      >
        <Pilcrow className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        className={toolbarState.h1 ? 'bg-muted text-primary shadow-sm' : 'hover:bg-muted/80'}
        title="Heading 1"
      >
        <Heading1 className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        className={toolbarState.h2 ? 'bg-muted text-primary shadow-sm' : 'hover:bg-muted/80'}
        title="Heading 2 (H2)"
      >
        <Heading2 className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        className={toolbarState.h3 ? 'bg-muted text-primary shadow-sm' : 'hover:bg-muted/80'}
        title="Heading 3 (H3)"
      >
        <Heading3 className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().toggleHeading({ level: 4 }).run()}
        className={toolbarState.h4 ? 'bg-muted text-primary shadow-sm' : 'hover:bg-muted/80'}
        title="Heading 4 (H4)"
      >
        <Heading4 className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().toggleHeading({ level: 5 }).run()}
        className={toolbarState.h5 ? 'bg-muted text-primary shadow-sm' : 'hover:bg-muted/80'}
        title="Heading 5 (H5)"
      >
        <Heading5 className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().toggleHeading({ level: 6 }).run()}
        className={toolbarState.h6 ? 'bg-muted text-primary shadow-sm' : 'hover:bg-muted/80'}
        title="Heading 6 (H6)"
      >
        <Heading6 className="h-4 w-4" />
      </Button>

      <div className="w-px h-6 bg-border mx-1" />

      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().toggleBulletList().run()}
        className={toolbarState.bulletList ? 'bg-muted text-primary shadow-sm' : 'hover:bg-muted/80'}
        title="Bullet List"
      >
        <List className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
        className={toolbarState.orderedList ? 'bg-muted text-primary shadow-sm' : 'hover:bg-muted/80'}
        title="Numbered List"
      >
        <ListOrdered className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
        className={toolbarState.blockquote ? 'bg-muted text-primary shadow-sm' : 'hover:bg-muted/80'}
        title="Blockquote"
      >
        <Quote className="h-4 w-4" />
      </Button>

      <div className="w-px h-6 bg-border mx-1" />

      <div className="flex items-center gap-1 relative">
        <input
          type="color"
          onInput={(event) => applyEditorTextColor(editor, (event.target as HTMLInputElement).value)}
          onChange={(event) => applyEditorTextColor(editor, event.target.value)}
          value={toolbarState.textColor}
          className="w-6 h-6 p-0 border border-border rounded cursor-pointer shrink-0 bg-transparent"
          title="Text Color"
        />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => editor.chain().focus().toggleHighlight({ color: '#ffcc00' }).run()}
          className={toolbarState.highlight ? 'bg-muted text-primary shadow-sm' : 'hover:bg-muted/80'}
          title="Highlight Text"
        >
          <Highlighter className="h-4 w-4" />
        </Button>
      </div>

      <div className="w-px h-6 bg-border mx-1" />

      <MediaLibraryModal 
        onInsert={(url) => (editor.chain().focus() as any).setImage({ src: url }).run()}
        trigger={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="hover:bg-muted/80 hover:text-primary transition-colors"
            title="Insert Image"
          >
            <ImageIcon className="h-4 w-4" />
          </Button>
        }
      />

      <div className="flex-1" />

      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().undo().run()}
        disabled={!toolbarState.canUndo}
        className="hover:bg-muted/80"
        title="Undo"
      >
        <Undo className="h-4 w-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => editor.chain().focus().redo().run()}
        disabled={!toolbarState.canRedo}
        className="hover:bg-muted/80"
        title="Redo"
      >
        <Redo className="h-4 w-4" />
      </Button>
    </div>
  )
}

export default function RichTextEditor({ content, onChange, onImageClick }: RichTextEditorProps) {
  const [selectedImage, setSelectedImage] = React.useState<string | null>(null)
  const [imageAlt, setImageAlt] = React.useState('')
  const [imageCaption, setImageCaption] = React.useState('')
  const [imageWidth, setImageWidth] = React.useState('100%')
  const [imageHeight, setImageHeight] = React.useState('auto')
  const [imageFloat, setImageFloat] = React.useState('none')

  // Link Modal State
  const [linkModalOpen, setLinkModalOpen] = React.useState(false)
  const [linkModalData, setLinkModalData] = React.useState<{
    href: string
    target: string | null
    rel: string | null
    isActive: boolean
  }>({
    href: '',
    target: null,
    rel: null,
    isActive: false,
  })

  // Table Modal & Context Menu State
  const [tableModalOpen, setTableModalOpen] = React.useState(false)
  const [tableContextMenu, setTableContextMenu] = React.useState<{ x: number; y: number } | null>(null)

  React.useEffect(() => {
    const handleImageSelect = (e: any) => {
      setSelectedImage(e.detail.src)
      setImageAlt(e.detail.alt)
      setImageCaption(e.detail.caption)
      setImageWidth(e.detail.width || '100%')
      setImageHeight(e.detail.height || 'auto')
      setImageFloat(e.detail.float || 'none')
    }
    const handleImageDeselect = () => {
      setTimeout(() => {
        setSelectedImage((current) => {
          return current ? null : null
        })
      }, 50)
    }
    
    document.addEventListener('tiptap:imageSelected', handleImageSelect)
    document.addEventListener('tiptap:imageDeselected', handleImageDeselect)

    return () => {
      document.removeEventListener('tiptap:imageSelected', handleImageSelect)
      document.removeEventListener('tiptap:imageDeselected', handleImageDeselect)
    }
  }, [])

  // Normalize legacy dark/black inline text colors on load without dropping any text or formatting.
  const [initialContentState] = React.useState(() => ({
    raw: content,
    cleaned: stripDarkColorsFromHtmlString(content),
  }))
  const syncedInitialContentRef = React.useRef(false)

  React.useEffect(() => {
    if (!syncedInitialContentRef.current) {
      syncedInitialContentRef.current = true
      if (initialContentState.cleaned !== initialContentState.raw) {
        onChange(initialContentState.cleaned)
      }
    }
  }, [initialContentState, onChange])

  const selectedImageRef = React.useRef<string | null>(selectedImage)
  React.useEffect(() => {
    selectedImageRef.current = selectedImage
  }, [selectedImage])

  const editorRef = React.useRef<Editor | null>(null)
  const handleOpenLinkModalRef = React.useRef<() => void>(() => {})

  const extensions = React.useMemo(
    () => [
      StarterKit.configure({
        link: false, // Managed by CustomLink
        heading: {
          levels: [1, 2, 3, 4, 5, 6],
        },
      }),
      CustomImage,
      TextStyle,
      CustomColor,
      TextAlign.configure({
        types: ['heading', 'paragraph', 'customImage'],
        alignments: ['left', 'center', 'right', 'justify'],
      }),
      Highlight.configure({ multicolor: true }),
      Table.configure({
        resizable: true,
        HTMLAttributes: {
          class: 'border-collapse table-auto w-full border border-border',
        },
      }),
      TableRow.configure({
        HTMLAttributes: {
          class: 'border-b border-border',
        },
      }),
      TableHeader.configure({
        HTMLAttributes: {
          class: 'border border-border p-2 font-bold bg-muted/50 text-left',
        },
      }),
      TableCell.configure({
        HTMLAttributes: {
          class: 'border border-border p-2',
        },
      }),
      CustomLink.configure({
        openOnClick: false,
      }),
      TableExitPlugin,
    ],
    []
  )

  const editorProps = React.useMemo(
    () => ({
      attributes: {
        class: 'prose prose-sm sm:prose lg:prose-lg xl:prose-xl prose-invert dark:prose-invert text-white caret-white [--tw-prose-body:#ffffff] [--tw-prose-invert-body:#ffffff] [--tw-prose-headings:#ffffff] [--tw-prose-invert-headings:#ffffff] [--tw-prose-bold:#ffffff] [--tw-prose-invert-bold:#ffffff] [--tw-prose-quotes:#ffffff] [--tw-prose-invert-quotes:#ffffff] [--tw-prose-counters:#ffffff] [--tw-prose-invert-counters:#ffffff] [--tw-prose-bullets:#ffffff] [--tw-prose-invert-bullets:#ffffff] [--tw-prose-code:#ffffff] [--tw-prose-invert-code:#ffffff] [--tw-prose-captions:#e5e7eb] [--tw-prose-invert-captions:#e5e7eb] focus:outline-none min-h-[500px] p-6 bg-background w-full max-w-none prose-p:leading-normal prose-p:my-1 prose-headings:font-bold prose-headings:my-1 prose-img:rounded-xl prose-a:text-blue-500 prose-a:no-underline hover:prose-a:text-blue-600 prose-li:my-0 prose-ul:my-1 prose-ol:my-1',
      },
      transformPastedHTML: (html: string) => sanitizePastedHtml(html),
      handleDOMEvents: {
        contextmenu: (view: EditorView, event: MouseEvent) => {
          const target = event.target as HTMLElement | null
          const tableElement = target?.closest('table')
          if (tableElement) {
            event.preventDefault()
            const pos = view.posAtCoords({ left: event.clientX, top: event.clientY })
            if (pos) {
              const tr = view.state.tr
              const resolved = view.state.doc.resolve(pos.pos)
              tr.setSelection(Selection.near(resolved))
              view.dispatch(tr)
              view.focus()
            }
            setTableContextMenu({ x: event.clientX, y: event.clientY })
            return true
          }
          return false
        },
      },
      handleKeyDown: (view: EditorView, event: KeyboardEvent) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
          event.preventDefault()
          handleOpenLinkModalRef.current()
          return true
        }
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'j') {
          event.preventDefault()
          editorRef.current?.chain().focus().setTextAlign('justify').run()
          return true
        }

        // Table Exit Navigation
        const { state } = view
        const { selection } = state
        const { $from } = selection

        let tableDepth = -1
        for (let d = $from.depth; d > 0; d--) {
          if ($from.node(d).type.name === 'table') {
            tableDepth = d
            break
          }
        }

        if (tableDepth !== -1) {
          const tableNode = $from.node(tableDepth)
          const tablePos = $from.before(tableDepth)
          const tableEndPos = tablePos + tableNode.nodeSize

          // Ctrl+Enter or Cmd+Enter: quickly exit to text below
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault()
            insertParagraphAfterTable(view)
            return true
          }

          // ArrowDown on the last row of the table
          if (event.key === 'ArrowDown') {
            const rowIndex = $from.index(tableDepth)
            const isLastRow = rowIndex === tableNode.childCount - 1
            if (isLastRow && tableEndPos >= state.doc.content.size) {
              event.preventDefault()
              insertParagraphAfterTable(view)
              return true
            }
          }

          // ArrowUp on the first row of the table
          if (event.key === 'ArrowUp') {
            const rowIndex = $from.index(tableDepth)
            const isFirstRow = rowIndex === 0
            if (isFirstRow && tablePos === 0) {
              event.preventDefault()
              insertParagraphBeforeTable(view)
              return true
            }
          }
        }

        return false
      },
      handlePaste: (view: EditorView, event: ClipboardEvent) => {
        if (event.clipboardData?.files?.length) {
          return false
        }
        
        const text = event.clipboardData?.getData('text/plain')
        const html = event.clipboardData?.getData('text/html') ?? ''
        const hasStructuralHtml = /<(?:a\b[^>]*href=|img\b[^>]*src=|table\b|tr\b|td\b|th\b|ul\b|ol\b|h[1-6]\b)/i.test(html)
        if (text && !hasStructuralHtml) {
          const normalized = text.replace(/\r\n/g, '\n')
          if (!normalized.includes('\n')) {
            event.preventDefault()
            const tr = view.state.tr
            const textStyleMark = view.state.schema.marks.textStyle
            if (textStyleMark) {
              const activeMarks = tr.storedMarks ?? view.state.selection.$from.marks()
              const activeTextStyle = activeMarks.find((mark: ProseMirrorMark) => mark.type === textStyleMark)
              if (activeTextStyle?.attrs?.color && isDarkOrUnreadableTextColor(activeTextStyle.attrs.color)) {
                const restAttrs = Object.fromEntries(
                  Object.entries(activeTextStyle.attrs).filter(([key]) => key !== 'color')
                )
                const hasOtherAttrs = Object.values(restAttrs).some(Boolean)
                const cleanedMarks = activeMarks.flatMap((mark: ProseMirrorMark) => {
                  if (mark.type !== textStyleMark) return [mark]
                  return hasOtherAttrs ? [textStyleMark.create(restAttrs)] : []
                })
                tr.setStoredMarks(cleanedMarks)
              }
            }
            tr.insertText(normalized)
            view.dispatch(tr)
            return true
          }
        }
        
        return false
      }
    }),
    []
  )

  const editor = useEditor({
    extensions,
    content: initialContentState.cleaned,
    editorProps,
    onUpdate: ({ editor }) => {
      onChange(editor.getHTML())
    },
  })

  React.useEffect(() => {
    editorRef.current = editor
    if (editor && typeof window !== 'undefined') {
      (window as any).__tiptapEditor = editor
    }
  }, [editor])

  const handleOpenLinkModal = React.useCallback(() => {
    if (!editor) return
    const attrs = editor.getAttributes('link')
    setLinkModalData({
      href: attrs.href || '',
      target: attrs.target || null,
      rel: attrs.rel || null,
      isActive: editor.isActive('link'),
    })
    setLinkModalOpen(true)
  }, [editor])

  React.useEffect(() => {
    handleOpenLinkModalRef.current = handleOpenLinkModal
  }, [handleOpenLinkModal])

  const bubbleMenuShouldShow = React.useCallback(
    ({ editor: ed, state }: { editor: Editor; state: EditorState }) => {
      if (selectedImageRef.current !== null || ed.isActive('customImage')) return true
      if (ed.isActive('table') || state.selection.empty) return false
      return true
    },
    []
  )

  const handleApplyLink = React.useCallback(
    ({ href, target, rel }: { href: string; target: string | null; rel: string | null }) => {
      if (!editor) return
      if (!href) {
        editor.chain().focus().extendMarkRange('link').unsetLink().run()
        return
      }
      editor
        .chain()
        .focus()
        .extendMarkRange('link')
        .setLink({ href, target: target || undefined, rel: rel || undefined })
        .run()
    },
    [editor]
  )

  const handleRemoveLink = React.useCallback(() => {
    if (!editor) return
    editor.chain().focus().extendMarkRange('link').unsetLink().run()
  }, [editor])

  React.useEffect(() => {
    if (editor) {
      // @ts-ignore
      window.insertImageIntoEditor = (url: string) => {
        (editor.chain().focus() as any).setImage({ src: url }).run()
      }
    }
  }, [editor])

  return (
    <div className="border border-border/60 rounded-xl bg-background shadow-sm hover:border-primary/30 transition-colors duration-300 relative w-full h-full flex flex-col">
      <MenuBar
        editor={editor}
        onImageClick={onImageClick}
        onOpenLinkModal={handleOpenLinkModal}
        onOpenTableModal={() => setTableModalOpen(true)}
      />

      {editor && (
        <BubbleMenu
          editor={editor}
          shouldShow={bubbleMenuShouldShow}
          className="flex flex-wrap max-w-2xl bg-popover text-popover-foreground shadow-lg border rounded-xl overflow-hidden p-1 gap-1 items-center z-50"
        >
          {selectedImage !== null && (
            <div className="flex flex-col gap-2 pr-2 border-r border-border mr-1 bg-muted/40 rounded-lg p-1">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground shrink-0 px-1">🖼 META</span>
                <input
                  type="text"
                  className="h-7 w-24 md:w-28 rounded-md border border-input bg-background px-2 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  value={imageAlt}
                  onChange={(e) => setImageAlt(e.target.value)}
                  onKeyDown={(e) => {
                    e.stopPropagation()
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      editor.chain().focus().updateAttributes('customImage', { alt: imageAlt, caption: imageCaption, width: imageWidth, height: imageHeight, float: imageFloat }).run()
                    }
                  }}
                  placeholder="Alt Text..."
                  title="Alt Text (SEO)"
                />
                <input
                  type="text"
                  className="h-7 w-24 md:w-28 rounded-md border border-input bg-background px-2 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  value={imageCaption}
                  onChange={(e) => setImageCaption(e.target.value)}
                  onKeyDown={(e) => {
                    e.stopPropagation()
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      editor.chain().focus().updateAttributes('customImage', { alt: imageAlt, caption: imageCaption, width: imageWidth, height: imageHeight, float: imageFloat }).run()
                    }
                  }}
                  placeholder="Caption..."
                  title="Image Caption"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground shrink-0 px-1">📏 SIZE</span>
                <input
                  type="text"
                  className="h-7 w-16 md:w-20 rounded-md border border-input bg-background px-2 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  value={imageWidth}
                  onChange={(e) => setImageWidth(e.target.value)}
                  onKeyDown={(e) => {
                    e.stopPropagation()
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      editor.chain().focus().updateAttributes('customImage', { alt: imageAlt, caption: imageCaption, width: imageWidth, height: imageHeight, float: imageFloat }).run()
                    }
                  }}
                  placeholder="Width"
                  title="Width (e.g. 100%, 300px)"
                />
                <input
                  type="text"
                  className="h-7 w-16 md:w-20 rounded-md border border-input bg-background px-2 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  value={imageHeight}
                  onChange={(e) => setImageHeight(e.target.value)}
                  onKeyDown={(e) => {
                    e.stopPropagation()
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      editor.chain().focus().updateAttributes('customImage', { alt: imageAlt, caption: imageCaption, width: imageWidth, height: imageHeight, float: imageFloat }).run()
                    }
                  }}
                  placeholder="Height"
                  title="Height (e.g. auto, 300px)"
                />
                <div className="w-px h-5 bg-border mx-1" />
                <Button
                  type="button" variant="ghost" size="sm" className={`h-7 px-2 text-xs ${imageFloat === 'left' ? 'bg-primary/20 text-primary' : ''}`}
                  onClick={() => { setImageFloat('left'); editor.chain().focus().updateAttributes('customImage', { float: 'left' }).run() }}
                  title="Wrap Text Right (Float Left)"
                >
                  Left
                </Button>
                <Button
                  type="button" variant="ghost" size="sm" className={`h-7 px-2 text-xs ${imageFloat === 'none' ? 'bg-primary/20 text-primary' : ''}`}
                  onClick={() => { setImageFloat('none'); editor.chain().focus().updateAttributes('customImage', { float: 'none' }).run() }}
                  title="Inline (No Float)"
                >
                  Center
                </Button>
                <Button
                  type="button" variant="ghost" size="sm" className={`h-7 px-2 text-xs ${imageFloat === 'right' ? 'bg-primary/20 text-primary' : ''}`}
                  onClick={() => { setImageFloat('right'); editor.chain().focus().updateAttributes('customImage', { float: 'right' }).run() }}
                  title="Wrap Text Left (Float Right)"
                >
                  Right
                </Button>
                <div className="flex-1" />
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0 ml-1"
                  onClick={() => {
                    editor.chain().focus().updateAttributes('customImage', { alt: imageAlt, caption: imageCaption, width: imageWidth, height: imageHeight, float: imageFloat }).run()
                  }}
                  title="Apply Changes"
                >
                  <Check className="h-4 w-4 text-green-600" />
                </Button>
              </div>
            </div>
          )}

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => editor.chain().focus().toggleBold().run()}
            className={editor.isActive('bold') ? 'bg-muted text-primary' : 'hover:bg-muted/80'}
            title="Bold"
          >
            <Bold className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className={editor.isActive('italic') ? 'bg-muted text-primary' : 'hover:bg-muted/80'}
            title="Italic"
          >
            <Italic className="h-4 w-4" />
          </Button>

          <div className="w-px h-6 bg-border mx-1" />

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              if (editor.isActive('customImage')) {
                editor.chain().focus().updateAttributes('customImage', { textAlign: 'left', float: 'none' }).run()
              } else {
                editor.chain().focus().setTextAlign('left').run()
              }
            }}
            className={editor.isActive({ textAlign: 'left' }) || editor.isActive('customImage', { textAlign: 'left' }) ? 'bg-muted text-primary' : 'hover:bg-muted/80'}
            title="Align Left"
          >
            <AlignLeft className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              if (editor.isActive('customImage')) {
                editor.chain().focus().updateAttributes('customImage', { textAlign: 'center', float: 'none' }).run()
              } else {
                editor.chain().focus().setTextAlign('center').run()
              }
            }}
            className={editor.isActive({ textAlign: 'center' }) || editor.isActive('customImage', { textAlign: 'center' }) ? 'bg-muted text-primary' : 'hover:bg-muted/80'}
            title="Align Center"
          >
            <AlignCenter className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              if (editor.isActive('customImage')) {
                editor.chain().focus().updateAttributes('customImage', { textAlign: 'right', float: 'none' }).run()
              } else {
                editor.chain().focus().setTextAlign('right').run()
              }
            }}
            className={editor.isActive({ textAlign: 'right' }) || editor.isActive('customImage', { textAlign: 'right' }) ? 'bg-muted text-primary' : 'hover:bg-muted/80'}
            title="Align Right"
          >
            <AlignRight className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              if (editor.isActive('customImage')) {
                editor.chain().focus().updateAttributes('customImage', { textAlign: 'justify', float: 'none' }).run()
              } else {
                editor.chain().focus().setTextAlign('justify').run()
              }
            }}
            className={editor.isActive({ textAlign: 'justify' }) || editor.isActive('customImage', { textAlign: 'justify' }) ? 'bg-muted text-primary' : 'hover:bg-muted/80'}
            title="Justify Align (Ctrl+J)"
          >
            <AlignJustify className="h-4 w-4" />
          </Button>

          <div className="w-px h-6 bg-border mx-1" />

          <div className="flex items-center gap-1 relative mx-1">
            <BubbleMenuColorInput editor={editor} />
          </div>

          <div className="w-px h-6 bg-border mx-1" />

          {/* Link in BubbleMenu */}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleOpenLinkModal}
            className={editor.isActive('link') ? 'bg-muted text-primary' : 'hover:bg-muted/80'}
            title="Insert or Edit Link (Ctrl+K)"
          >
            <LinkIcon className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleRemoveLink}
            disabled={!editor.isActive('link')}
            className="hover:bg-muted/80"
            title="Remove Link"
          >
            <Unlink className="h-4 w-4" />
          </Button>

          <div className="w-px h-6 bg-border mx-1" />

          {/* Semantic Headings & Paragraph in BubbleMenu */}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => editor.chain().focus().setParagraph().run()}
            className={editor.isActive('paragraph') && !editor.isActive('heading') ? 'bg-muted text-primary' : 'hover:bg-muted/80'}
            title="Paragraph"
          >
            <Pilcrow className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
            className={editor.isActive('heading', { level: 1 }) ? 'bg-muted text-primary' : 'hover:bg-muted/80'}
            title="Heading 1"
          >
            <Heading1 className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            className={editor.isActive('heading', { level: 2 }) ? 'bg-muted text-primary' : 'hover:bg-muted/80'}
            title="Heading 2 (H2)"
          >
            <Heading2 className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
            className={editor.isActive('heading', { level: 3 }) ? 'bg-muted text-primary' : 'hover:bg-muted/80'}
            title="Heading 3 (H3)"
          >
            <Heading3 className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => editor.chain().focus().toggleHeading({ level: 4 }).run()}
            className={editor.isActive('heading', { level: 4 }) ? 'bg-muted text-primary' : 'hover:bg-muted/80'}
            title="Heading 4 (H4)"
          >
            <Heading4 className="h-4 w-4" />
          </Button>

          <div className="w-px h-6 bg-border mx-1" />

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            className={editor.isActive('bulletList') ? 'bg-muted text-primary' : 'hover:bg-muted/80'}
            title="Bullet List"
          >
            <List className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            className={editor.isActive('orderedList') ? 'bg-muted text-primary' : 'hover:bg-muted/80'}
            title="Numbered List"
          >
            <ListOrdered className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
            className={editor.isActive('blockquote') ? 'bg-muted text-primary' : 'hover:bg-muted/80'}
            title="Blockquote"
          >
            <Quote className="h-4 w-4" />
          </Button>

          <div className="w-px h-6 bg-border mx-1" />

          <MediaLibraryModal 
            onInsert={(url) => (editor.chain().focus() as any).setImage({ src: url }).run()}
            trigger={
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="hover:bg-muted/80 hover:text-primary transition-colors"
                title="Insert Image"
              >
                <ImageIcon className="h-4 w-4" />
              </Button>
            }
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => editor.chain().focus().toggleHighlight({ color: '#ffcc00' }).run()}
            className={editor.isActive('highlight') ? 'bg-muted text-primary' : 'hover:bg-muted/80'}
            title="Highlight Text"
          >
            <Highlighter className="h-4 w-4" />
          </Button>
        </BubbleMenu>
      )}

      <div className="flex-1 w-full relative min-h-[500px]">
        <EditorContent editor={editor} className="flex-1 w-full" />
      </div>


      {/* Link Edit Dialog */}
      <LinkModal
        isOpen={linkModalOpen}
        onClose={() => setLinkModalOpen(false)}
        initialUrl={linkModalData.href}
        initialTarget={linkModalData.target}
        initialRel={linkModalData.rel}
        isActive={linkModalData.isActive}
        onApply={handleApplyLink}
        onRemove={handleRemoveLink}
      />

      {/* Table Insert Dialog */}
      <TableModal
        isOpen={tableModalOpen}
        onClose={() => setTableModalOpen(false)}
        onInsert={(rows, cols, withHeaderRow) => {
          if (!editor) return

          const { state, dispatch } = editor.view
          const { schema, selection } = state
          const { $from } = selection

          const tableNode = createTable(schema, rows, cols, withHeaderRow)
          const pNode = schema.nodes.paragraph.create()
          const tr = state.tr

          // Check if cursor is currently inside an existing table to prevent accidental nesting
          let insideTableDepth = -1
          for (let d = $from.depth; d > 0; d--) {
            if ($from.node(d).type.name === 'table') {
              insideTableDepth = d
              break
            }
          }

          let insertPos: number

          if (insideTableDepth !== -1) {
            // Never nest a table inside a table cell!
            // Move insertion position to after the current table
            const tableEndPos = $from.after(insideTableDepth)
            const nextNode = tableEndPos < tr.doc.content.size ? tr.doc.resolve(tableEndPos).nodeAfter : null
            if (nextNode && nextNode.type.name === 'paragraph') {
              insertPos = tableEndPos + nextNode.nodeSize
            } else {
              tr.insert(tableEndPos, schema.nodes.paragraph.create())
              insertPos = tableEndPos + 2
            }
          } else {
            const currentParent = $from.parent
            const isCurrentEmptyTextblock = currentParent.isTextblock && currentParent.content.size === 0
            const isAtDocStart = $from.pos <= 1

            if (isAtDocStart && isCurrentEmptyTextblock) {
              // Document starts with empty paragraph: keep it, insert table after it
              insertPos = 2
            } else if (isCurrentEmptyTextblock) {
              // Empty paragraph in document: replace it with the table
              const blockStart = $from.before()
              const blockEnd = $from.after()
              tr.delete(blockStart, blockEnd)
              insertPos = blockStart
            } else {
              // Existing paragraph with text (e.g. "Hello|"): insert after it
              insertPos = $from.after()
            }
          }

          // Insert entry paragraph before table if preceding node is not already an empty paragraph
          let tableInsertPos = insertPos
          const beforeNode = insertPos > 0 ? tr.doc.resolve(insertPos).nodeBefore : null
          const isBeforeEmptyP = beforeNode && beforeNode.type.name === 'paragraph' && beforeNode.content.size === 0
          if (!isBeforeEmptyP) {
            const entryP = schema.nodes.paragraph.create()
            tr.insert(tableInsertPos, entryP)
            tableInsertPos += entryP.nodeSize
          }

          // Insert table
          tr.insert(tableInsertPos, tableNode)
          const tableEnd = tableInsertPos + tableNode.nodeSize

          // Insert exit paragraph after table if following node is not already an empty paragraph
          const afterNode = tableEnd < tr.doc.content.size ? tr.doc.resolve(tableEnd).nodeAfter : null
          const isAfterEmptyP = afterNode && afterNode.type.name === 'paragraph' && afterNode.content.size === 0
          if (!isAfterEmptyP) {
            const exitP = schema.nodes.paragraph.create()
            tr.insert(tableEnd, exitP)
          }

          // Move Selection into the independent paragraph outside and below the table
          const targetPos = Math.min(tableEnd + 1, tr.doc.content.size)
          tr.setSelection(TextSelection.create(tr.doc, targetPos))

          dispatch(tr.scrollIntoView())
          editor.view.focus()
        }}
      />

      {/* Table Right-Click Context Menu */}
      {editor && (
        <TableContextMenu
          editor={editor}
          position={tableContextMenu}
          onClose={() => setTableContextMenu(null)}
        />
      )}

      <Button
        type="button"
        variant="default"
        size="icon"
        className="fixed bottom-6 right-6 h-12 w-12 rounded-full shadow-2xl z-50 transition-transform hover:scale-110 hover:-translate-y-1 bg-primary text-primary-foreground"
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        title="Scroll to Top"
      >
        <ArrowUp className="h-6 w-6" />
      </Button>
    </div>
  )
}
