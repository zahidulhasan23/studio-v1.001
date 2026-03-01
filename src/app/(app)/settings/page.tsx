'use client';

import { useState, useEffect, useMemo } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  MoreHorizontal,
  PlusCircle,
  Home,
  TrendingUp,
  TrendingDown,
  DollarSign,
  FileText,
  Shapes,
  UploadCloud,
  Landmark,
  ScrollText,
  Sheet,
  PieChart,
  AlertTriangle,
  Eye,
  EyeOff,
  Trash2,
  Loader2,
  Palette,
  Type,
  Check,
  GraduationCap,
  Settings2,
  Paintbrush,
  X,
  Languages,
  Bold,
  ArrowUpDown,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
  DialogClose,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Checkbox } from '@/components/ui/checkbox';
import { useCollection, useFirestore, useUser, useMemoFirebase } from '@/firebase';
import { 
  collection, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  getDocs, 
} from 'firebase/firestore';
import type { Organization, CustomPalette, HeadingLine } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { cn } from '@/lib/utils';
import { Switch } from '@/components/ui/switch';

const GLOBAL_ADMIN_EMAIL = 'zahidulhasan23@gmail.com';

const orgFormSchema = z.object({
  name: z.string().min(2, 'Organization name must be at least 2 characters.'),
});

const reportSettingsSchema = z.object({
  pdfBodyFontSize: z.coerce.number().min(6).max(24),
  pdfHeadingFontSize: z.coerce.number().min(8).max(36),
});

const headingLineSchema = z.object({
  text: z.string().min(1, 'Required'),
  fontSize: z.coerce.number().min(6).max(72),
  isBold: z.boolean(),
  spacing: z.coerce.number().min(0).max(50),
  isArabic: z.boolean(),
});

const headingFormSchema = z.object({
  lines: z.array(headingLineSchema),
});

const customPaletteFormSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters.'),
  background: z.string().startsWith('#', 'Must be a hex color'),
  card: z.string().startsWith('#', 'Must be a hex color'),
  primary: z.string().startsWith('#', 'Must be a hex color'),
});

type OrgFormValues = z.infer<typeof orgFormSchema>;
type ReportSettingsFormValues = z.infer<typeof reportSettingsSchema>;
type HeadingFormValues = z.infer<typeof headingFormSchema>;
type CustomPaletteFormValues = z.infer<typeof customPaletteFormSchema>;

const availablePageIds = [
    '/dashboard',
    '/income',
    '/expenses',
    '/donations',
    '/student-fees',
    '/reports',
    '/reports/summary',
    '/categories',
    '/upload-file',
    '/bank-transactions',
    '/liabilities',
    '/balance-sheet',
  ];

const availablePages = [
  { id: '/dashboard', label: 'Dashboard', icon: Home },
  { id: '/income', label: 'Income', icon: TrendingUp },
  { id: '/expenses', label: 'Expenses', icon: TrendingDown },
  { id: '/donations', label: 'Monthly Donations', icon: DollarSign },
  { id: '/student-fees', label: 'Student Fees', icon: GraduationCap },
  { id: '/reports', label: 'Reports', icon: FileText },
  { id: '/reports/summary', label: 'Summary Report', icon: PieChart },
  { id: '/categories', label: 'Categories', icon: Shapes },
  { id: '/upload-file', label: 'Upload File', icon: UploadCloud },
  { id: '/bank-transactions', label: 'Bank Transactions', icon: Landmark },
  { id: '/liabilities', label: 'Liabilities', icon: ScrollText },
  { id: '/balance-sheet', label: 'Balance Sheet', icon: Sheet },
];

const fonts = [
  { id: 'inter', name: 'Inter', description: 'Modern Default' },
  { id: 'roboto', name: 'Roboto', description: 'Functional' },
  { id: 'poppins', name: 'Poppins', description: 'Friendly' },
  { id: 'nunito', name: 'Nunito', description: 'Rounded' },
  { id: 'montserrat', name: 'Montserrat', description: 'Bold' },
  { id: 'lato', name: 'Lato', description: 'Professional' },
  { id: 'opensans', name: 'Open Sans', description: 'Readable' },
  { id: 'quicksand', name: 'Quicksand', description: 'Soft Rounded' },
  { id: 'raleway', name: 'Raleway', description: 'Elegant' },
  { id: 'oswald', name: 'Oswald', description: 'Condensed' },
  { id: 'merriweather', name: 'Merriweather', description: 'Classic Serif' },
  { id: 'playfair', name: 'Playfair', description: 'Sophisticated' },
  { id: 'librebaskerville', name: 'Libre Baskerville', description: 'Academic' },
  { id: 'ubuntu', name: 'Ubuntu', description: 'Technical' },
  { id: 'lora', name: 'Lora', description: 'Literary' },
  { id: 'fira', name: 'Fira Code', description: 'Technical' },
];

const presetPalettes = [
  { id: 'green', name: 'Emerald Forest', colors: ['bg-[#ecf4f0]', 'bg-[#ffffff]', 'bg-[#1a4d2e]'] },
  { id: 'blue', name: 'Ocean Blue', colors: ['bg-[#f0f7ff]', 'bg-[#ffffff]', 'bg-[#2563eb]'] },
  { id: 'purple', name: 'Royal Purple', colors: ['bg-[#f5f0ff]', 'bg-[#ffffff]', 'bg-[#9333ea]'] },
  { id: 'orange', name: 'Sunset Glow', colors: ['bg-[#fff7f0]', 'bg-[#ffffff]', 'bg-[#f97316]'] },
  { id: 'rose', name: 'Vintage Rose', colors: ['bg-[#fff0f5]', 'bg-[#ffffff]', 'bg-[#e11d48]'] },
  { id: 'slate', name: 'Clean Slate', colors: ['bg-[#f1f5f9]', 'bg-[#ffffff]', 'bg-[#334155]'] },
  { id: 'midnight', name: 'Deep Night', colors: ['bg-[#020617]', 'bg-[#0f172a]', 'bg-[#3b82f6]'] },
  { id: 'forest-deep', name: 'Deep Forest', colors: ['bg-[#05140a]', 'bg-[#0a2414]', 'bg-[#1a4d2e]'] },
  { id: 'oceania', name: 'Deep Oceania', colors: ['bg-[#071a1f]', 'bg-[#0c2a30]', 'bg-[#0e7490]'] },
  { id: 'nordic', name: 'Nordic Clean', colors: ['bg-[#f0f4f8]', 'bg-[#ffffff]', 'bg-[#3b5998]'] },
  { id: 'crimson', name: 'Crimson Night', colors: ['bg-[#1a0505]', 'bg-[#2a0a0a]', 'bg-[#991b1b]'] },
  { id: 'earth', name: 'Terra Clay', colors: ['bg-[#fdf8f4]', 'bg-[#ffffff]', 'bg-[#78350f]'] },
  { id: 'lavender', name: 'Soft Lavender', colors: ['bg-[#faf5ff]', 'bg-[#ffffff]', 'bg-[#7c3aed]'] },
  { id: 'sage', name: 'Nature Sage', colors: ['bg-[#f1f8f1]', 'bg-[#ffffff]', 'bg-[#365314]'] },
  { id: 'solar', name: 'Warm Solar', colors: ['bg-[#fffbeb]', 'bg-[#ffffff]', 'bg-[#b45309]'] },
  { id: 'cyber', name: 'Cyber Neon', colors: ['bg-[#020617]', 'bg-[#0a0f1e]', 'bg-[#06b6d4]'] },
  { id: 'coffee', name: 'Rich Espresso', colors: ['bg-[#170f0a]', 'bg-[#231812]', 'bg-[#451a03]'] },
  { id: 'ghost', name: 'Ghost White', colors: ['bg-[#fafafa]', 'bg-[#ffffff]', 'bg-[#171717]'] },
  { id: 'royal', name: 'Royal Gold', colors: ['bg-[#0f172a]', 'bg-[#1e293b]', 'bg-[#eab308]'] },
  { id: 'indigo', name: 'Classic Indigo', colors: ['bg-[#f5f7ff]', 'bg-[#ffffff]', 'bg-[#4338ca]'] },
  { id: 'apple-light', name: 'Apple Light', colors: ['bg-[#fafafa]', 'bg-[#ffffff]', 'bg-[#000000]'] },
  { id: 'apple-dark', name: 'Apple Dark', colors: ['bg-[#0d0d0d]', 'bg-[#1a1a1a]', 'bg-[#f5f5f7]'] },
  { id: 'windows-light', name: 'Windows Light', colors: ['bg-[#f3f3f3]', 'bg-[#ffffff]', 'bg-[#0078d4]'] },
  { id: 'windows-dark', name: 'Windows Dark', colors: ['bg-[#202020]', 'bg-[#2d2d2d]', 'bg-[#60cdff]'] },
  { id: 'pixel-light', name: 'Pixel Light', colors: ['bg-[#fff8f6]', 'bg-[#ffffff]', 'bg-[#ff5722]'] },
  { id: 'pixel-dark', name: 'Pixel Dark', colors: ['bg-[#1a1c1e]', 'bg-[#252a2d]', 'bg-[#ff8a65]'] },
  { id: 'material-deep', name: 'Material Deep', colors: ['bg-[#121212]', 'bg-[#1e1e1e]', 'bg-[#bb86fc]'] },
  { id: 'titanium', name: 'Titanium', colors: ['bg-[#262626]', 'bg-[#333333]', 'bg-[#d4d4d4]'] },
  { id: 'midnight-oled', name: 'Midnight OLED', colors: ['bg-[#000000]', 'bg-[#0a0a0a]', 'bg-[#2196f3]'] },
  { id: 'nordic-night', name: 'Nordic Night', colors: ['bg-[#1a1b26]', 'bg-[#24283b]', 'bg-[#7aa2f7]'] },
];

function ManageHeadingDialog({
  isOpen,
  onOpenChange,
  organization,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  organization: Organization | null;
}) {
  const firestore = useFirestore();
  const { toast } = useToast();

  const form = useForm<HeadingFormValues>({
    resolver: zodResolver(headingFormSchema),
    defaultValues: {
      lines: [],
    },
  });

  const { fields, append, remove, move } = useFieldArray({
    control: form.control,
    name: "lines",
  });

  useEffect(() => {
    if (organization?.reportHeadingLines && organization.reportHeadingLines.length > 0) {
      form.reset({ lines: organization.reportHeadingLines });
    } else {
      form.reset({
        lines: [
          { text: organization?.name || "", fontSize: 18, isBold: true, spacing: 5, isArabic: false },
        ],
      });
    }
  }, [organization, form]);

  const onSubmit = (data: HeadingFormValues) => {
    if (!firestore || !organization) return;
    updateDoc(doc(firestore, 'organizations', organization.id), { 
      reportHeadingLines: data.lines 
    })
      .then(() => {
        toast({ title: 'Heading Updated', description: 'Report heading settings saved.' });
        onOpenChange(false);
      });
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle>Manage Report Heading</DialogTitle>
          <DialogDescription>Add and format lines for PDF reports. Line 1 is typically used for the title.</DialogDescription>
        </DialogHeader>
        <div className="flex-1 overflow-y-auto pr-2">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <div className="space-y-4">
                {fields.map((field, index) => (
                  <Card key={field.id} className="relative group">
                    <CardContent className="p-4 pt-6">
                      <div className="grid gap-4">
                        <div className="flex items-start gap-2">
                          <div className="flex flex-col gap-1 mt-2">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6"
                              onClick={() => index > 0 && move(index, index - 1)}
                              disabled={index === 0}
                            >
                              <ArrowUpDown className="h-3 w-3" />
                            </Button>
                          </div>
                          <FormField
                            control={form.control}
                            name={`lines.${index}.text`}
                            render={({ field }) => (
                              <FormItem className="flex-1">
                                <FormControl>
                                  <Input 
                                    placeholder="Enter line text..." 
                                    {...field} 
                                    className={cn(form.watch(`lines.${index}.isArabic`) && "text-right font-serif")}
                                  />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="text-destructive h-10 w-10"
                            onClick={() => remove(index)}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>

                        <div className="flex flex-wrap items-center gap-6 text-xs bg-muted/30 p-2 rounded-md">
                          <div className="flex items-center gap-2">
                            <Label className="text-[10px] uppercase font-bold text-muted-foreground">Size</Label>
                            <FormField
                              control={form.control}
                              name={`lines.${index}.fontSize`}
                              render={({ field }) => (
                                <FormControl>
                                  <Input type="number" className="h-7 w-16 text-xs" {...field} />
                                </FormControl>
                              )}
                            />
                          </div>

                          <div className="flex items-center gap-2">
                            <Label className="text-[10px] uppercase font-bold text-muted-foreground">Bold</Label>
                            <FormField
                              control={form.control}
                              name={`lines.${index}.isBold`}
                              render={({ field }) => (
                                <FormControl>
                                  <Switch 
                                    checked={field.value} 
                                    onCheckedChange={field.onChange}
                                    className="scale-75"
                                  />
                                </FormControl>
                              )}
                            />
                          </div>

                          <div className="flex items-center gap-2">
                            <Label className="text-[10px] uppercase font-bold text-muted-foreground">Space Below (mm)</Label>
                            <FormField
                              control={form.control}
                              name={`lines.${index}.spacing`}
                              render={({ field }) => (
                                <FormControl>
                                  <Input type="number" className="h-7 w-16 text-xs" {...field} />
                                </FormControl>
                              )}
                            />
                          </div>

                          <div className="flex items-center gap-2">
                            <Label className="text-[10px] uppercase font-bold text-muted-foreground">Arabic Font</Label>
                            <FormField
                              control={form.control}
                              name={`lines.${index}.isArabic`}
                              render={({ field }) => (
                                <FormControl>
                                  <Switch 
                                    checked={field.value} 
                                    onCheckedChange={field.onChange}
                                    className="scale-75"
                                  />
                                </FormControl>
                              )}
                            />
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>

              <Button
                type="button"
                variant="outline"
                className="w-full border-dashed"
                onClick={() => append({ text: "", fontSize: 12, isBold: false, spacing: 2, isArabic: false })}
              >
                <PlusCircle className="mr-2 h-4 w-4" /> Add Line
              </Button>

              <DialogFooter className="pt-4 sticky bottom-0 bg-background">
                <Button type="submit">Save All Heading Lines</Button>
              </DialogFooter>
            </form>
          </Form>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ManagePagesDialog({
  isOpen,
  onOpenChange,
  organization,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  organization: Organization | null;
}) {
  const firestore = useFirestore();
  const { toast } = useToast();

  const form = useForm({
    defaultValues: {
      pages: [] as string[],
    },
  });

  useEffect(() => {
    if (organization) {
      form.reset({
        pages: organization.activePages || availablePages.map(p => p.id)
      });
    }
  }, [organization, form]);

  const onSubmit = (data: { pages: string[] }) => {
    if (!firestore || !organization) return;
    const orgDocRef = doc(firestore, 'organizations', organization.id);
    
    updateDoc(orgDocRef, { activePages: data.pages })
        .then(() => {
            toast({ title: 'Pages Updated', description: `Active pages for ${organization?.name} have been saved.` });
            onOpenChange(false);
        })
        .catch((err) => errorEmitter.emit('permission-error', new FirestorePermissionError({ path: orgDocRef.path, operation: 'update' })));
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Manage Pages for {organization?.name}</DialogTitle>
          <DialogDescription>Select accessible pages.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {availablePages.map((item) => (
                <FormField key={item.id} control={form.control} name="pages" render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                    <div className="flex items-center space-x-3"><item.icon className="h-5 w-5 text-muted-foreground" /><FormLabel className="font-normal !mt-0">{item.label}</FormLabel></div>
                    <FormControl><Checkbox checked={field.value?.includes(item.id)} onCheckedChange={(checked) => checked ? field.onChange([...field.value, item.id]) : field.onChange(field.value.filter(v => v !== item.id))} /></FormControl>
                  </FormItem>
                )} />
              ))}
            </div>
            <DialogFooter><DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose><Button type="submit">Save Changes</Button></DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}

export default function SettingsPage() {
  const { user, userData } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [currentOrganization, setCurrentOrganization] = useState<Organization | null>(null);
  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [pagesDialogOpen, setPagesDialogOpen] = useState(false);
  const [pagesDialogOrg, setPagesDialogOrg] = useState<Organization | null>(null);
  
  const [headingDialogOpen, setHeadingDialogOpen] = useState(false);
  const [headingDialogOrg, setHeadingDialogOrg] = useState<Organization | null>(null);

  const [customPaletteDialogOpen, setCustomPaletteDialogOpen] = useState(false);
  const paletteForm = useForm<CustomPaletteFormValues>({
    resolver: zodResolver(customPaletteFormSchema),
    defaultValues: { name: '', background: '#ffffff', card: '#ffffff', primary: '#1a4d2e' },
  });

  const [isDangerZoneVisible, setIsDangerZoneVisible] = useState(false);
  const [isResetButtonVisible, setIsResetButtonVisible] = useState(false);
  const [showDangerConfirm, setShowDangerConfirm] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isResetConfirmationOpen, setIsResetConfirmationOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');

  const isGlobalAdmin = user?.email?.toLowerCase() === GLOBAL_ADMIN_EMAIL;

  const organizationsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return collection(firestore, 'organizations');
  }, [firestore, user]);

  const { data: organizations, isLoading: loading } = useCollection<Organization>(organizationsQuery);

  const currentUserOrg = useMemo(() => {
    if (!organizations || !userData?.organizationId) return null;
    return organizations.find(org => org.id === userData.organizationId);
  }, [organizations, userData?.organizationId]);

  const orgForm = useForm<OrgFormValues>({
    resolver: zodResolver(orgFormSchema),
    defaultValues: { name: '' },
  });

  const reportSettingsForm = useForm<ReportSettingsFormValues>({
    resolver: zodResolver(reportSettingsSchema),
    defaultValues: { 
      pdfBodyFontSize: 12, 
      pdfHeadingFontSize: 14 
    },
  });

  useEffect(() => {
    if (currentUserOrg) {
      reportSettingsForm.reset({
        pdfBodyFontSize: currentUserOrg.pdfBodyFontSize || 12,
        pdfHeadingFontSize: currentUserOrg.pdfHeadingFontSize || 14,
      });
    }
  }, [currentUserOrg, reportSettingsForm]);

  const handleReportSettingsSubmit = (values: ReportSettingsFormValues) => {
    if (!firestore || !userData?.organizationId) return;
    const orgRef = doc(firestore, 'organizations', userData.organizationId);
    updateDoc(orgRef, values)
      .then(() => {
        toast({ title: 'Report Settings Updated' });
      })
      .catch((err) => errorEmitter.emit('permission-error', new FirestorePermissionError({ path: orgRef.path, operation: 'update' })));
  };

  useEffect(() => {
    if (dialogMode === 'edit' && currentOrganization) {
      orgForm.reset({ name: currentOrganization.name });
    } else {
      orgForm.reset({ name: '' });
    }
  }, [dialogMode, currentOrganization, orgForm]);

  const handleUpdateAppearance = (values: { font?: string; color?: string }) => {
    if (!firestore || !user) return;
    const userRef = doc(firestore, 'users', user.uid);
    const newAppearance = { ...userData?.appearance, ...values };
    
    updateDoc(userRef, { appearance: newAppearance }).then(() => {
      toast({ title: 'Appearance Updated' });
    });
  };

  const handleAddCustomPalette = (values: CustomPaletteFormValues) => {
    if (!firestore || !user) return;
    const userRef = doc(firestore, 'users', user.uid);
    const newPalette: CustomPalette = {
      id: `custom-${Date.now()}`,
      ...values,
    };
    
    const existingPalettes = userData?.appearance?.customPalettes || [];
    const newAppearance = {
      ...userData?.appearance,
      customPalettes: [...existingPalettes, newPalette],
      color: newPalette.id, // Automatically select the new palette
    };

    updateDoc(userRef, { appearance: newAppearance }).then(() => {
      toast({ title: 'Palette Created' });
      setCustomPaletteDialogOpen(false);
      paletteForm.reset();
    });
  };

  const handleDeleteCustomPalette = (id: string) => {
    if (!firestore || !user) return;
    const userRef = doc(firestore, 'users', user.uid);
    const existingPalettes = userData?.appearance?.customPalettes || [];
    const updatedPalettes = existingPalettes.filter(p => p.id !== id);
    
    const activeColor = userData?.appearance?.color === id ? 'green' : userData?.appearance?.color;

    updateDoc(userRef, { 
      'appearance.customPalettes': updatedPalettes,
      'appearance.color': activeColor
    }).then(() => {
      toast({ title: 'Palette Removed' });
    });
  };

  const handleAddNew = () => { setDialogMode('add'); setCurrentOrganization(null); setDialogOpen(true); };
  const handleEdit = (org: Organization) => { setDialogMode('edit'); setCurrentOrganization(org); setDialogOpen(true); };
  const handleDeleteConfirm = (org: Organization) => { setCurrentOrganization(org); setDeleteDialogOpen(true); };
  const handleManagePages = (org: Organization) => { setPagesDialogOrg(org); setPagesDialogOpen(true); };
  const handleManageHeading = (org: Organization) => { setHeadingDialogOrg(org); setHeadingDialogOpen(true); };

  const onOrgSubmit = (values: OrgFormValues) => {
    if (!firestore || !user) return;

    if (dialogMode === 'add') {
      const orgData = { 
        name: values.name, 
        logo: 'Landmark',
        activePages: availablePageIds,
        members: { [user.uid]: 'Admin' }
      };
      addDoc(collection(firestore, 'organizations'), orgData)
        .then(() => {
          toast({ title: 'Organization added', description: `${values.name} has been created.` });
        })
        .catch((serverError) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: 'organizations',
            operation: 'create',
            requestResourceData: orgData,
          }));
        });
    } else if (currentOrganization) {
      const docRef = doc(firestore, 'organizations', currentOrganization.id);
      const dataToSave = { name: values.name };
      updateDoc(docRef, dataToSave)
        .then(() => {
          toast({ title: 'Organization updated', description: 'Your changes have been saved.' });
        })
        .catch((serverError) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: docRef.path,
            operation: 'update',
            requestResourceData: dataToSave,
          }));
        });
    }
    setDialogOpen(false);
  };

  const handleFactoryReset = async () => {
    if (!firestore || !isGlobalAdmin) return;
    
    setIsResetting(true);

    try {
      const orgsQuery = collection(firestore, 'organizations');
      const orgsSnap = await getDocs(orgsQuery);
      
      for (const orgDoc of orgsSnap.docs) {
        const orgId = orgDoc.id;

        const liabilitiesPath = `organizations/${orgId}/liabilities`;
        const liabilitiesSnap = await getDocs(collection(firestore, liabilitiesPath));
        for (const liabilityDoc of liabilitiesSnap.docs) {
          const paymentsPath = `${liabilitiesPath}/${liabilityDoc.id}/payments`;
          const paymentsSnap = await getDocs(collection(firestore, paymentsPath));
          for (const paymentDoc of paymentsSnap.docs) {
            await deleteDoc(paymentDoc.ref);
          }
        }

        const subcollectionsToDelete = [
          'income', 'expenses', 'donors', 'categories', 'bankAccounts', 
          'liabilities', 'userOrganizationRoles', 'bankTransactions', 'studentFees'
        ];

        for (const sub of subcollectionsToDelete) {
          const subPath = `organizations/${orgId}/${sub}`;
          const subSnap = await getDocs(collection(firestore, subPath));
          for (const docToDelete of subSnap.docs) {
            await deleteDoc(docToDelete.ref);
          }
        }
        
        await deleteDoc(doc(firestore, 'organizations', orgId));
      }

      const usersSnap = await getDocs(collection(firestore, 'users'));
      for (const uDoc of usersSnap.docs) {
        if (uDoc.data().email?.toLowerCase() !== GLOBAL_ADMIN_EMAIL) {
          await deleteDoc(uDoc.ref);
        }
      }

      toast({ title: 'Factory Reset Complete' });
      window.location.reload();

    } catch (err) {
      console.error("Factory Reset failed:", err);
      toast({ variant: 'destructive', title: 'Reset Failed' });
    } finally {
      setIsResetting(false);
      setIsResetConfirmationOpen(false);
    }
  };

  return (
    <>
      <PageHeader title="Settings" description="Manage your account, organization, and look and feel." />
      <div className="space-y-6">
        
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2"><Palette className="h-5 w-5 text-primary" /><CardTitle>Appearance</CardTitle></div>
            <CardDescription>Customize typography and colors.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-12">
            
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground"><Type className="h-4 w-4" /> Typography</div>
              <div className="grid gap-3 grid-cols-2 md:grid-cols-4 lg:grid-cols-8">
                {fonts.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => handleUpdateAppearance({ font: f.id })}
                    className={cn(
                      "flex flex-col items-center justify-center p-4 rounded-xl border text-center transition-all hover:bg-accent/50 group",
                      userData?.appearance?.font === f.id ? "border-primary bg-primary/5 ring-2 ring-primary shadow-sm" : "border-border bg-card"
                    )}
                  >
                    <span className="font-bold text-lg block group-hover:scale-110 transition-transform">Aa</span>
                    <span className="text-[10px] text-muted-foreground mt-1 truncate w-full">{f.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground"><Paintbrush className="h-4 w-4" /> Preset Palettes</div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                {presetPalettes.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => handleUpdateAppearance({ color: p.id })}
                    className={cn(
                      "flex flex-col items-start p-4 rounded-xl border text-left transition-all hover:bg-accent/50 relative overflow-hidden",
                      userData?.appearance?.color === p.id ? "border-primary bg-primary/5 ring-2 ring-primary shadow-md" : "border-border bg-card"
                    )}
                  >
                    <div className="flex items-center gap-3 mb-3">
                      <div className="flex -space-x-2">
                        {p.colors.map((c, i) => (
                          <div key={i} className={cn("h-6 w-6 rounded-full border border-white/20 shadow-sm", c)} />
                        ))}
                      </div>
                      <span className="font-bold text-sm truncate">{p.name}</span>
                    </div>
                    {userData?.appearance?.color === p.id && <Check className="absolute top-2 right-2 h-4 w-4 text-primary" />}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground"><Paintbrush className="h-4 w-4" /> Your Custom Palettes</div>
                <Button variant="outline" size="sm" onClick={() => setCustomPaletteDialogOpen(true)}><PlusCircle className="mr-2 h-4 w-4" /> Create New</Button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                {userData?.appearance?.customPalettes?.map((p) => (
                  <div key={p.id} className="relative group">
                    <button
                      onClick={() => handleUpdateAppearance({ color: p.id })}
                      className={cn(
                        "w-full flex flex-col items-start p-4 rounded-xl border text-left transition-all hover:bg-accent/50",
                        userData?.appearance?.color === p.id ? "border-primary bg-primary/5 ring-2 ring-primary shadow-md" : "border-border bg-card"
                      )}
                    >
                      <div className="flex items-center gap-3 mb-3">
                        <div className="flex -space-x-2">
                          <div className="h-6 w-6 rounded-full border border-white/20 shadow-sm" style={{ backgroundColor: p.background }} />
                          <div className="h-6 w-6 rounded-full border border-white/20 shadow-sm" style={{ backgroundColor: p.card }} />
                          <div className="h-6 w-6 rounded-full border border-white/20 shadow-sm" style={{ backgroundColor: p.primary }} />
                        </div>
                        <span className="font-bold text-sm truncate">{p.name}</span>
                      </div>
                      {userData?.appearance?.color === p.id && <Check className="absolute top-2 right-2 h-4 w-4 text-primary" />}
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleDeleteCustomPalette(p.id); }}
                      className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-destructive text-destructive-foreground opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center shadow-md hover:scale-110"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                {(!userData?.appearance?.customPalettes || userData?.appearance?.customPalettes.length === 0) && (
                  <div className="col-span-full py-10 border-2 border-dashed rounded-xl flex flex-col items-center justify-center text-muted-foreground">
                    <Paintbrush className="h-8 w-8 mb-2 opacity-20" />
                    <p className="text-xs">No custom palettes yet.</p>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
              <div className="flex items-center gap-2"><FileText className="h-5 w-5 text-primary" /><CardTitle>Report Settings</CardTitle></div>
              <CardDescription>Customize PDF report styles for the current organization.</CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...reportSettingsForm}>
                <form onSubmit={reportSettingsForm.handleSubmit(handleReportSettingsSubmit)} className="space-y-6">
                  <div className="grid sm:grid-cols-2 gap-6">
                    <FormField
                      control={reportSettingsForm.control}
                      name="pdfBodyFontSize"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>PDF Body Font Size</FormLabel>
                          <FormControl>
                            <Input type="number" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={reportSettingsForm.control}
                      name="pdfHeadingFontSize"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>PDF Heading Font Size</FormLabel>
                          <FormControl>
                            <Input type="number" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <div className="flex justify-end">
                    <Button type="submit">Save Report Settings</Button>
                  </div>
                </form>
              </Form>
            </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div><CardTitle>Manage Organizations</CardTitle><CardDescription>Add, edit, and manage your organizations.</CardDescription></div>
              <Button onClick={handleAddNew}><PlusCircle className="mr-2 h-4 w-4" /> Add Organization</Button>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader><TableRow><TableHead>Organization Name</TableHead><TableHead className="text-right w-[400px]">Actions</TableHead></TableRow></TableHeader>
              <TableBody>
                {loading ? <TableRow><TableCell colSpan={2}>Loading...</TableCell></TableRow> : organizations?.map((org) => (
                  <TableRow key={org.id}>
                    <TableCell className="font-semibold">{org.name}</TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center space-x-2">
                        <Button variant="outline" size="sm" onClick={() => handleManageHeading(org)}>
                          <Settings2 className="mr-2 h-3 w-3" /> Manage Heading
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => handleManagePages(org)}>Manage Pages</Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild><Button size="icon" variant="ghost"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                          <DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => handleEdit(org)}>Edit</DropdownMenuItem><DropdownMenuItem className="text-destructive" onSelect={() => handleDeleteConfirm(org)}>Delete</DropdownMenuItem></DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {isGlobalAdmin && (
          <div className="pt-10 border-t">
            <Button variant={isDangerZoneVisible ? "outline" : "destructive"} onClick={() => isDangerZoneVisible ? setIsDangerZoneVisible(false) : setShowDangerConfirm(true)} className="font-bold">
              {isDangerZoneVisible ? <><EyeOff className="mr-2 h-4 w-4" /> HIDE DANGER ZONE</> : <><AlertTriangle className="mr-2 h-4 w-4" /> DANGER</>}
            </Button>
            {isDangerZoneVisible && (
              <Card className="mt-6 border-destructive bg-destructive/5">
                <CardHeader><CardTitle className="text-destructive flex items-center gap-2"><AlertTriangle className="h-6 w-6" /> Danger Zone</CardTitle><CardDescription>Irreversible administrative actions.</CardDescription></CardHeader>
                <CardContent className="space-y-6">
                  <div className="flex flex-col space-y-2">
                    <h3 className="text-lg font-bold">Factory Reset</h3>
                    <p className="text-sm text-muted-foreground">This will permanently delete all financial data and users (except you).</p>
                    <div className="pt-4">
                      {!isResetButtonVisible ? <Button variant="link" className="text-muted-foreground p-0 h-auto" onClick={() => setIsResetButtonVisible(true)}><Eye className="mr-1 h-3 w-3" /> Show Reset Button</Button> : (
                        <div className="flex flex-col items-start gap-4">
                           <Button variant="destructive" size="lg" className="font-black px-10 animate-pulse hover:animate-none" onClick={() => setIsResetConfirmationOpen(true)} disabled={isResetting}>
                            {isResetting ? <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> WIPING...</> : <><Trash2 className="mr-2 h-5 w-5" /> PERFORM FACTORY RESET</>}
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setIsResetButtonVisible(false)}>Hide</Button>
                        </div>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>

      <Dialog open={customPaletteDialogOpen} onOpenChange={setCustomPaletteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Custom Palette</DialogTitle>
            <DialogDescription>Define your own 3-color environment.</DialogDescription>
          </DialogHeader>
          <Form {...paletteForm}>
            <form onSubmit={paletteForm.handleSubmit(handleAddCustomPalette)} className="space-y-4">
              <FormField control={paletteForm.control} name="name" render={({ field }) => (
                <FormItem><FormLabel>Palette Name</FormLabel><FormControl><Input placeholder="e.g. My Brand Colors" {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <div className="grid grid-cols-3 gap-4">
                <FormField control={paletteForm.control} name="background" render={({ field }) => (
                  <FormItem><FormLabel>Background</FormLabel><FormControl><div className="flex items-center gap-2"><Input type="color" className="w-12 h-10 p-1 cursor-pointer" {...field} /><Input className="flex-1 font-mono text-xs uppercase" maxLength={7} {...field} /></div></FormControl></FormItem>
                )} />
                <FormField control={paletteForm.control} name="card" render={({ field }) => (
                  <FormItem><FormLabel>Card</FormLabel><FormControl><div className="flex items-center gap-2"><Input type="color" className="w-12 h-10 p-1 cursor-pointer" {...field} /><Input className="flex-1 font-mono text-xs uppercase" maxLength={7} {...field} /></div></FormControl></FormItem>
                )} />
                <FormField control={paletteForm.control} name="primary" render={({ field }) => (
                  <FormItem><FormLabel>Primary</FormLabel><FormControl><div className="flex items-center gap-2"><Input type="color" className="w-12 h-10 p-1 cursor-pointer" {...field} /><Input className="flex-1 font-mono text-xs uppercase" maxLength={7} {...field} /></div></FormControl></FormItem>
                )} />
              </div>
              <DialogFooter><Button type="submit">Create Palette</Button></DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialogMode === 'add' ? 'Add a new organization' : 'Edit organization'}</DialogTitle>
            <DialogDescription>{dialogMode === 'add' ? 'Enter a name for your new organization.' : `You are editing ${currentOrganization?.name}.`}</DialogDescription>
          </DialogHeader>
          <Form {...orgForm}>
            <form onSubmit={orgForm.handleSubmit(onOrgSubmit)} className="space-y-4">
              <FormField control={orgForm.control} name="name" render={({ field }) => (
                <FormItem><FormLabel>Organization Name</FormLabel><FormControl><Input placeholder="e.g. GreenByte Financial" {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <DialogFooter><DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose><Button type="submit">Save Organization</Button></DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
      
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Are you sure?</AlertDialogTitle><AlertDialogDescription>This will permanently delete the organization "{currentOrganization?.name}". This action cannot be undone.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => { if (!firestore || !currentOrganization) return; deleteDoc(doc(firestore, 'organizations', currentOrganization.id)).then(() => toast({ title: 'Deleted' })); setDeleteDialogOpen(false); }} className="bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showDangerConfirm} onOpenChange={setShowDangerConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle className="text-destructive">Enter Danger Zone?</AlertDialogTitle><AlertDialogDescription>This will show irreversible administrative actions. Please be careful.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => { setIsDangerZoneVisible(true); setShowDangerConfirm(false); }} className="bg-destructive hover:bg-destructive/90">Enter</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={isResetConfirmationOpen} onOpenChange={setIsResetConfirmationOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive">Confirm Factory Reset</AlertDialogTitle>
            <AlertDialogDescription>This is an irreversible action. All organizations, financial data, and non-admin users will be permanently deleted. To confirm, please type <b className="text-destructive select-none">FACTORY RESET</b> in the box below.</AlertDialogDescription>
          </AlertDialogHeader>
          <Input value={resetConfirmText} onChange={(e) => setResetConfirmText(e.target.value)} onPaste={(e) => e.preventDefault()} placeholder="FACTORY RESET" className="my-4" />
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setResetConfirmText('')}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleFactoryReset} disabled={resetConfirmText !== 'FACTORY RESET' || isResetting} className="bg-destructive hover:bg-destructive/90">{isResetting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Resetting...</> : 'Confirm Reset'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ManagePagesDialog isOpen={pagesDialogOpen} onOpenChange={setPagesDialogOpen} organization={pagesDialogOrg} />
      <ManageHeadingDialog isOpen={headingDialogOpen} onOpenChange={setHeadingDialogOpen} organization={headingDialogOrg} />
    </>
  );
}
