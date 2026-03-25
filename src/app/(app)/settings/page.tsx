'use client';

import { useState, useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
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
  PlusCircle,
  FileText,
  AlertTriangle,
  Eye,
  EyeOff,
  Trash2,
  Loader2,
  Palette,
  Type,
  Check,
  Paintbrush,
  X,
  ShieldAlert,
  Edit,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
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
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useCollection, useFirestore, useUser, useMemoFirebase } from '@/firebase';
import { 
  collection, 
  updateDoc, 
  deleteDoc, 
  doc, 
  getDocs, 
  query, 
  where 
} from 'firebase/firestore';
import type { Organization, CustomPalette } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { BackupRestoreCard } from './BackupRestoreCard';
import { GoogleDriveBackupCard } from './GoogleDriveBackupCard';

const customPaletteFormSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(2, 'Name must be at least 2 characters.'),
  background: z.string().startsWith('#', 'Must be a hex color'),
  card: z.string().startsWith('#', 'Must be a hex color'),
  primary: z.string().startsWith('#', 'Must be a hex color'),
});

const pdfFontFormSchema = z.object({
  headingFontSize: z.coerce.number().min(8).max(24),
  bodyFontSize: z.coerce.number().min(6).max(18),
});

type CustomPaletteFormValues = z.infer<typeof customPaletteFormSchema>;
type PdfFontFormValues = z.infer<typeof pdfFontFormSchema>;

const fonts = [
  { id: 'inter', name: 'Inter' },
  { id: 'roboto', name: 'Roboto' },
  { id: 'poppins', name: 'Poppins' },
  { id: 'nunito', name: 'Nunito' },
  { id: 'montserrat', name: 'Montserrat' },
  { id: 'lato', name: 'Lato' },
  { id: 'opensans', name: 'Open Sans' },
  { id: 'quicksand', name: 'Quicksand' },
  { id: 'raleway', name: 'Raleway' },
  { id: 'oswald', name: 'Oswald' },
  { id: 'merriweather', name: 'Merriweather' },
  { id: 'playfair', name: 'Playfair Display' },
  { id: 'librebaskerville', name: 'Libre Baskerville' },
  { id: 'ubuntu', name: 'Ubuntu' },
  { id: 'lora', name: 'Lora' },
  { id: 'fira', name: 'Fira Code' },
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

export default function SettingsPage() {
  const { user, userData } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [customPaletteDialogOpen, setCustomPaletteDialogOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  const paletteForm = useForm<CustomPaletteFormValues>({
    resolver: zodResolver(customPaletteFormSchema),
    defaultValues: { name: '', background: '#ffffff', card: '#ffffff', primary: '#1a4d2e' },
  });

  const pdfFontForm = useForm<PdfFontFormValues>({
    resolver: zodResolver(pdfFontFormSchema),
    defaultValues: {
      headingFontSize: 12,
      bodyFontSize: 10,
    },
  });

  const [isDangerZoneVisible, setIsDangerZoneVisible] = useState(false);
  const [isResetButtonVisible, setIsResetButtonVisible] = useState(false);
  const [showDangerConfirm, setShowDangerConfirm] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isResetConfirmationOpen, setIsResetConfirmationOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');

  const userRole = userData?.role;
  const isGlobalAdmin = userRole === 'Global Admin';
  const canAccessSettings = userRole === 'Admin' || isGlobalAdmin;

  const organizationsQuery = useMemoFirebase(() => {
    if (!firestore || !user || !userData) return null;

    if (userData.role === 'Global Admin') {
      return collection(firestore, 'organizations');
    } else if (userData.organizationId) {
      return query(collection(firestore, 'organizations'), where('__name__', '==', userData.organizationId));
    } else {
      return null;
    }
  }, [firestore, user, userData]);

  const { data: organizations } = useCollection<Organization>(organizationsQuery);
  
  const activeOrganization = useMemo(() => {
    if (!organizations || !userData?.organizationId) return null;
    return organizations.find(org => org.id === userData.organizationId);
  }, [organizations, userData?.organizationId]);

  useEffect(() => {
    if (activeOrganization) {
      if (activeOrganization.pdfFontSizes) {
        pdfFontForm.reset(activeOrganization.pdfFontSizes);
      } else {
        pdfFontForm.reset({ headingFontSize: 12, bodyFontSize: 10 });
      }
    }
  }, [activeOrganization, pdfFontForm]);

  const handleUpdateAppearance = (values: { font?: string; color?: string }) => {
    if (!firestore || !user) return;
    const userRef = doc(firestore, 'users', user.uid);
    const newAppearance = { ...userData?.appearance, ...values };
    
    updateDoc(userRef, { appearance: newAppearance }).then(() => {
      toast({ title: 'Appearance Updated' });
    });
  };

  const handleSaveCustomPalette = (values: CustomPaletteFormValues) => {
    if (!firestore || !user) return;
    const userRef = doc(firestore, 'users', user.uid);
    const existingPalettes = userData?.appearance?.customPalettes || [];
    
    let newPalettes;
    let newPaletteId = values.id;

    if (isEditing) {
      // Update existing palette
      newPalettes = existingPalettes.map(p => p.id === values.id ? { ...p, ...values } : p);
    } else {
      // Add new palette
      newPaletteId = `custom-${Date.now()}`;
      const newPalette: CustomPalette = { ...values, id: newPaletteId };
      newPalettes = [...existingPalettes, newPalette];
    }

    const newAppearance = {
      ...userData?.appearance,
      customPalettes: newPalettes,
      color: newPaletteId, // Automatically switch to the new/edited palette
    };

    updateDoc(userRef, { appearance: newAppearance }).then(() => {
      toast({ title: isEditing ? 'Palette Updated' : 'Palette Created' });
      setCustomPaletteDialogOpen(false);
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

  const openCreatePaletteDialog = () => {
    setIsEditing(false);
    paletteForm.reset({ name: '', background: '#ffffff', card: '#f8f8f8', primary: '#1a4d2e' });
    setCustomPaletteDialogOpen(true);
  };

  const openEditPaletteDialog = (palette: CustomPalette) => {
    setIsEditing(true);
    paletteForm.reset(palette);
    setCustomPaletteDialogOpen(true);
  };

  const onPdfFontSubmit = (data: PdfFontFormValues) => {
    if (!firestore || !activeOrganization) return;
    updateDoc(doc(firestore, 'organizations', activeOrganization.id), { pdfFontSizes: data })
      .then(() => {
        toast({ title: 'PDF Font Sizes Updated' });
      });
  };

  const handleFactoryReset = async () => {
    if (!firestore || !isGlobalAdmin) {
      toast({ variant: 'destructive', title: 'Permission Denied', description: 'You do not have permission to perform this action.' });
      return;
    }
    setIsResetting(true);
    toast({ title: 'Resetting Financial Data...', description: 'Please do not navigate away from this page.' });

    const financialSubCollections = [
      'income', 'expenses', 'donations', 'studentFees', 'students', 'monthlyDonors',
      'bankAccounts', 'bankTransactions', 'auditLog', 'categories', 'liabilities'
    ];

    try {
      const orgsSnap = await getDocs(collection(firestore, 'organizations'));

      for (const orgDoc of orgsSnap.docs) {
        // For liabilities, we need to delete the nested 'payments' sub-collection first
        const liabilitiesSnap = await getDocs(collection(orgDoc.ref, 'liabilities'));
        for (const liabilityDoc of liabilitiesSnap.docs) {
          const paymentsSnap = await getDocs(collection(liabilityDoc.ref, 'payments'));
          for (const paymentDoc of paymentsSnap.docs) {
            await deleteDoc(paymentDoc.ref);
          }
          // After deleting payments, delete the liability document itself
          await deleteDoc(liabilityDoc.ref);
        }

        // Now, delete documents from all other specified financial sub-collections
        for (const subCollectionName of financialSubCollections) {
          if (subCollectionName === 'liabilities') continue; // Already handled

          const subCollectionSnap = await getDocs(collection(orgDoc.ref, subCollectionName));
          for (const subDoc of subCollectionSnap.docs) {
            await deleteDoc(subDoc.ref);
          }
        }
      }

      toast({ title: 'Financial Data Cleared', description: 'All financial data has been successfully reset. The page will now reload.' });
      
      setTimeout(() => {
        window.location.reload();
      }, 2000);

    } catch (err: any) {
      console.error("Factory Reset Failed:", err);
      toast({ 
        variant: 'destructive', 
        title: 'Reset Failed', 
        description: err.message || 'An unknown error occurred during the data reset.' 
      });
    } finally {
      setIsResetting(false);
      setIsResetConfirmationOpen(false);
    }
  };

  if (!userData) {
    return <div className="flex items-center justify-center min-h-[400px]"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  if (!canAccessSettings) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
        <ShieldAlert className="h-16 w-16 text-destructive opacity-50" />
        <h2 className="text-xl font-bold">Access Denied</h2>
        <p className="text-muted-foreground text-center max-w-xs">
          You do not have permission to view this page. Please contact an administrator.
        </p>
      </div>
    );
  }

  return (
    <>
      <PageHeader title="Settings" description="Manage your account, organization, and look and feel." />
      <div className="space-y-6">
        
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2"><Palette className="h-5 w-5 text-primary" /><CardTitle>Appearance</CardTitle></div>
            <CardDescription>Customize typography and colors for your user account.</CardDescription>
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
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                {presetPalettes.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => handleUpdateAppearance({ color: p.id })}
                    className={cn(
                      "flex flex-col items-start p-4 rounded-xl border text-left transition-all hover:bg-accent/50 relative overflow-hidden",
                      userData?.appearance?.color === p.id ? "border-primary bg-primary/5 ring-2 ring-primary shadow-md" : "border-border bg-card"
                    )}
                  >
                    <div className="flex items-center gap-3 mb-3 w-full">
                      <div className="flex -space-x-2 flex-shrink-0">
                        {p.colors.map((c, i) => (
                          <div key={i} className={cn("h-6 w-6 rounded-full border border-white/20 shadow-sm", c)} />
                        ))}
                      </div>
                      <span className="font-bold text-sm truncate min-w-0">{p.name}</span>
                    </div>
                    {userData?.appearance?.color === p.id && <Check className="absolute top-2 right-2 h-4 w-4 text-primary" />}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground"><Paintbrush className="h-4 w-4" /> Your Custom Palettes</div>
                <Button variant="outline" size="sm" onClick={openCreatePaletteDialog}><PlusCircle className="mr-2 h-4 w-4" /> Create New</Button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                {userData?.appearance?.customPalettes?.map((p) => (
                  <div key={p.id} className="relative group">
                    <button
                      onClick={() => handleUpdateAppearance({ color: p.id })}
                      className={cn(
                        "flex flex-col items-start p-4 rounded-xl border text-left transition-all hover:bg-accent/50 w-full",
                        userData?.appearance?.color === p.id ? "border-primary bg-primary/5 ring-2 ring-primary shadow-md" : "border-border bg-card"
                      )}
                    >
                      <div className="flex items-center gap-3 mb-3 w-full">
                        <div className="flex -space-x-2 flex-shrink-0">
                          <div className="h-6 w-6 rounded-full border border-white/20 shadow-sm" style={{ backgroundColor: p.background }} />
                          <div className="h-6 w-6 rounded-full border border-white/20 shadow-sm" style={{ backgroundColor: p.card }} />
                          <div className="h-6 w-6 rounded-full border border-white/20 shadow-sm" style={{ backgroundColor: p.primary }} />
                        </div>
                        <span className="font-bold text-sm truncate min-w-0">{p.name}</span>
                      </div>
                      {userData?.appearance?.color === p.id && <Check className="absolute top-2 right-2 h-4 w-4 text-primary" />}
                    </button>
                    <div className="absolute -top-2 -right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                            onClick={(e) => { e.stopPropagation(); openEditPaletteDialog(p); }}
                            className="h-6 w-6 rounded-full bg-blue-500 text-white flex items-center justify-center shadow-md hover:scale-110"
                        >
                            <Edit className="h-3 w-3" />
                        </button>
                        <button
                            onClick={(e) => { e.stopPropagation(); handleDeleteCustomPalette(p.id); }}
                            className="h-6 w-6 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center shadow-md hover:scale-110"
                        >
                            <X className="h-3 w-3" />
                        </button>
                    </div>
                  </div>
                ))}
                 {userData?.appearance?.customPalettes?.length === 0 && (
                    <p className="text-sm text-muted-foreground italic col-span-full">You haven&apos;t created any custom palettes yet.</p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-primary" />
                <CardTitle>PDF Report Settings</CardTitle>
              </div>
              <CardDescription>
                Customize PDF report font sizes for your currently active organization: <span className="font-semibold text-primary">{activeOrganization?.name || '...'}</span>
              </CardDescription>
          </CardHeader>
          <CardContent>
            {activeOrganization ? (
                <Form {...pdfFontForm}>
                  <form onSubmit={pdfFontForm.handleSubmit(onPdfFontSubmit)} className="flex items-end gap-4">
                    <FormField control={pdfFontForm.control} name="headingFontSize" render={({ field }) => (
                      <FormItem><FormLabel>Heading Font Size</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField control={pdfFontForm.control} name="bodyFontSize" render={({ field }) => (
                      <FormItem><FormLabel>Body Font Size</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
                    )} />
                    <Button type="submit">Save PDF Fonts</Button>
                  </form>
                </Form>
            ) : (
                <p className="text-sm text-muted-foreground">
                    { !userData ? 'Loading user data...' : 'No active organization selected. Please select an organization from the sidebar.'}
                </p>
            )}
          </CardContent>
        </Card>

        <BackupRestoreCard />
        
        <GoogleDriveBackupCard />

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
            <DialogTitle>{isEditing ? 'Edit Custom Palette' : 'Create Custom Palette'}</DialogTitle>
            <DialogDescription>{isEditing ? 'Modify your personalized color scheme.' : 'Define your own 3-color environment.'}</DialogDescription>
          </DialogHeader>
          <Form {...paletteForm}>
            <form onSubmit={paletteForm.handleSubmit(handleSaveCustomPalette)} className="space-y-4">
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
              <DialogFooter><Button type="submit">{isEditing ? 'Save Changes' : 'Create Palette'}</Button></DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={showDangerConfirm} onOpenChange={setShowDangerConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle className="text-destructive">Enter Danger Zone?</AlertDialogTitle><AlertDialogDescription>This will show irreversible administrative actions. Please be careful.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { setIsDangerZoneVisible(true); setShowDangerConfirm(false); }} className="bg-destructive hover:bg-destructive/90">Enter</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={isResetConfirmationOpen} onOpenChange={setIsResetConfirmationOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive">Confirm Factory Reset</AlertDialogTitle>
            <AlertDialogDescription>This will permanently delete all financial and operational data including income, expenses, donations, students, monthly donors, bank accounts, and bank transactions. Organizations, users, and their roles will NOT be affected. To confirm, please type <b className="text-destructive select-none">FACTORY RESET</b> in the box below.</AlertDialogDescription>
          </AlertDialogHeader>
          <Input value={resetConfirmText} onChange={(e) => setResetConfirmText(e.target.value)} onPaste={(e) => e.preventDefault()} placeholder="FACTORY RESET" className="my-4" />
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setResetConfirmText('')}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleFactoryReset} disabled={resetConfirmText !== 'FACTORY RESET' || isResetting} className="bg-destructive hover:bg-destructive/90">{isResetting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Resetting...</> : 'Confirm Reset'}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}