import { useEffect, useState } from 'react';
import { Alert, ScrollView, Text, TextInput, View } from 'react-native';
import { AppButton, ui } from '../components/ui/app-layout';
import { GuidedSetupStep, useHelpAvailability } from '../components/halo-help';
import { type EmergencyContact, getEmergencyContactEmails, loadEmergencyContacts, saveEmergencyContacts } from '../lib/emergencyContact';

export default function EmergencyContactScreen() {
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [formVisible, setFormVisible] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useHelpAvailability(busy);

  useEffect(() => {
    let active = true;
    loadEmergencyContacts()
      .then((saved) => {
        if (!active) return;
        setContacts(saved);
        setFormVisible(saved.length === 0);
      })
      .catch(() => active && setError('Could not load the saved contacts.'))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  function startAdd() {
    setName('');
    setEmail('');
    setEditingIndex(null);
    setFormVisible(true);
    setError('');
  }

  function startEdit(index: number) {
    setName(contacts[index].name);
    setEmail(contacts[index].email);
    setEditingIndex(index);
    setFormVisible(true);
    setError('');
  }

  async function save() {
    const next = { name: name.trim(), email: email.trim().toLowerCase() };
    if (!next.name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next.email)) {
      setError('Enter a name and a valid email address.');
      return;
    }
    if (contacts.some((contact, index) => index !== editingIndex && contact.email === next.email)) {
      setError('That email address is already saved.');
      return;
    }
    const updated = [...contacts];
    if (editingIndex === null) updated.push(next);
    else updated[editingIndex] = next;
    try { getEmergencyContactEmails(updated); }
    catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Check your contact email addresses.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await saveEmergencyContacts(updated);
      setContacts(updated);
      setFormVisible(false);
      setEditingIndex(null);
      setName('');
      setEmail('');
    } catch {
      setError('Could not save the contacts. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  function confirmRemove(index: number) {
    Alert.alert('Remove emergency contact?', `Remove ${contacts[index].name}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove', style: 'destructive', onPress: async () => {
          const updated = contacts.filter((_, i) => i !== index);
          setBusy(true);
          setError('');
          try {
            await saveEmergencyContacts(updated);
            setContacts(updated);
            setFormVisible(updated.length === 0);
            setEditingIndex(null);
            setName('');
            setEmail('');
          } catch {
            setError('Could not remove the contact. Please try again.');
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  }

  return (
    <ScrollView style={ui.screen} contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
      <View style={ui.pageHeader}>
        <Text style={ui.heading}>Emergency contacts</Text>
        <Text style={ui.body}>Manage your trusted circle. Choose up to 10 people to receive your distress emails.</Text>
      </View>
      <GuidedSetupStep id="contacts" complete={!loading && contacts.length > 0} disabled={loading || busy || formVisible} />
      {loading ? <Text>Loading contacts…</Text> : (
        <>
          <View style={ui.card}>
            <Text style={ui.title} accessibilityRole="header">Saved contacts ({contacts.length}/10)</Text>
            <Text style={ui.body}>{contacts.length ? 'Every person listed here receives your confirmed distress alerts.' : 'Add your first contact below so someone can receive your alerts.'}</Text>
          {contacts.map((contact, index) => (
            <View key={contact.email} style={ui.inset}>
              <Text style={ui.title}>{contact.name}</Text>
              <Text style={ui.body}>{contact.email}</Text>
              <View style={ui.actionRow}>
                <AppButton secondary style={ui.actionButton} title="Edit" accessibilityLabel={`Edit ${contact.name}`} onPress={() => startEdit(index)} disabled={busy} />
                <AppButton destructive style={ui.actionButton} title="Remove" accessibilityLabel={`Remove ${contact.name}`} onPress={() => confirmRemove(index)} disabled={busy} />
              </View>
            </View>
          ))}
          </View>
          {formVisible ? (
            <View style={ui.card}>
              <Text style={ui.title} accessibilityRole="header">{editingIndex === null ? 'Add a contact' : 'Edit contact'}</Text>
              <Text style={ui.body}>Enter their name and the email address where they should receive alerts.</Text>
              <Text style={ui.label}>Contact name</Text>
              <TextInput style={ui.input} value={name} onChangeText={setName}
                accessibilityLabel="Contact name" placeholder="Enter their full name" placeholderTextColor="#57657B" autoCapitalize="words" editable={!busy} />
              <Text style={ui.label}>Email address</Text>
              <TextInput style={ui.input} value={email} onChangeText={setEmail}
                accessibilityLabel="Email address" placeholder="Enter their email address" placeholderTextColor="#57657B" keyboardType="email-address"
                autoCapitalize="none" autoCorrect={false} editable={!busy} />
              <View style={ui.divider}>
              <AppButton title={busy ? 'Saving...' : 'Save contact'} onPress={() => void save()} disabled={busy} />
              <AppButton secondary title="Cancel" onPress={() => {
                setFormVisible(false); setEditingIndex(null); setName(''); setEmail(''); setError('');
              }} disabled={busy} />
              </View>
              {!!error && <Text style={ui.error} accessibilityRole="alert">{error}</Text>}
            </View>
          ) : (
            <View style={ui.card}>
              <Text style={ui.title} accessibilityRole="header">Add someone you trust</Text>
              <AppButton title={contacts.length >= 10 ? 'All 10 contact slots are filled' : 'Add a contact'} onPress={startAdd} disabled={busy || contacts.length >= 10} />
            </View>
          )}
          {!!error && !formVisible && <Text style={ui.error} accessibilityRole="alert">{error}</Text>}
          <View style={ui.card}>
            <Text style={ui.title} accessibilityRole="header">What your contacts receive</Text>
            <Text style={ui.body}>A confirmed distress alert emails all saved contacts. Your phone location is included when you enable Location Sharing and a position is available.</Text>
          </View>
        </>
      )}
    </ScrollView>
  );
}
